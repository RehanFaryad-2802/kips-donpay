ALTER TABLE public.donation_rate_limits
ALTER COLUMN cooldown_ms TYPE bigint USING cooldown_ms::bigint;

ALTER TABLE public.donation_rate_limits
ADD COLUMN IF NOT EXISTS cooldown_override_ms bigint;

UPDATE public.donation_rate_limits
SET cooldown_override_ms = cooldown_ms
WHERE cooldown_override_ms IS NULL
  AND cooldown_ms <> 7200000;

CREATE OR REPLACE FUNCTION public.submit_campaign_donation(
  p_campaign_id text,
  p_identity_hash text,
  p_donor_name text,
  p_account_name text,
  p_donation jsonb,
  p_limit_after integer,
  p_default_cooldown_ms bigint
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_donations jsonb;
  v_limit public.donation_rate_limits%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_next_count integer;
  v_blocked_until timestamptz;
BEGIN
  SELECT donations
  INTO v_donations
  FROM public.campus_fund
  WHERE id = 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campus fund record not found';
  END IF;

  INSERT INTO public.donation_rate_limits (
    campaign_id, identity_hash, donor_name, account_name, cooldown_ms
  )
  VALUES (
    p_campaign_id, p_identity_hash, p_donor_name, p_account_name, p_default_cooldown_ms
  )
  ON CONFLICT (campaign_id, identity_hash) DO NOTHING;

  UPDATE public.donation_rate_limits
  SET cooldown_ms = COALESCE(cooldown_override_ms, p_default_cooldown_ms)
  WHERE campaign_id = p_campaign_id
    AND identity_hash = p_identity_hash;

  SELECT *
  INTO v_limit
  FROM public.donation_rate_limits
  WHERE campaign_id = p_campaign_id
    AND identity_hash = p_identity_hash
  FOR UPDATE;

  IF NOT v_limit.rate_limit_exempt
     AND v_limit.accepted_count >= p_limit_after
     AND v_limit.blocked_until IS NOT NULL
     AND v_limit.cooldown_override_ms IS NULL THEN
    v_blocked_until := v_limit.updated_at
      + make_interval(secs => v_limit.cooldown_ms::double precision / 1000);
    IF v_blocked_until IS DISTINCT FROM v_limit.blocked_until THEN
      UPDATE public.donation_rate_limits
      SET blocked_until = v_blocked_until
      WHERE campaign_id = p_campaign_id
        AND identity_hash = p_identity_hash;
      v_limit.blocked_until := v_blocked_until;
    END IF;
  END IF;

  IF NOT v_limit.rate_limit_exempt
     AND v_limit.accepted_count >= p_limit_after
     AND v_limit.blocked_until IS NOT NULL
     AND v_limit.blocked_until > v_now THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'retryAt', v_limit.blocked_until,
      'rateLimit', jsonb_build_object(
        'acceptedCount', v_limit.accepted_count,
        'blockedUntil', v_limit.blocked_until,
        'cooldownMs', v_limit.cooldown_ms,
        'exempt', v_limit.rate_limit_exempt
      )
    );
  END IF;

  v_next_count := v_limit.accepted_count + 1;
  v_blocked_until := NULL;
  IF NOT v_limit.rate_limit_exempt AND v_next_count >= p_limit_after THEN
    v_blocked_until := v_now + make_interval(secs => v_limit.cooldown_ms::double precision / 1000);
  END IF;

  UPDATE public.donation_rate_limits
  SET donor_name = p_donor_name,
      account_name = p_account_name,
      accepted_count = v_next_count,
      blocked_until = v_blocked_until,
      updated_at = v_now
  WHERE campaign_id = p_campaign_id
    AND identity_hash = p_identity_hash;

  UPDATE public.campus_fund
  SET donations = jsonb_build_array(p_donation) || COALESCE(v_donations, '[]'::jsonb)
  WHERE id = 1;

  RETURN jsonb_build_object(
    'allowed', true,
    'donation', p_donation,
    'rateLimit', jsonb_build_object(
      'acceptedCount', v_next_count,
      'blockedUntil', v_blocked_until,
      'cooldownMs', v_limit.cooldown_ms,
      'exempt', v_limit.rate_limit_exempt
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_campaign_donation(text, text, text, text, jsonb, integer, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_campaign_donation(text, text, text, text, jsonb, integer, bigint) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_campaign_donation(text, text, text, text, jsonb, integer, bigint) TO service_role;
DROP FUNCTION IF EXISTS public.submit_campaign_donation(text, text, text, text, jsonb, integer);

CREATE OR REPLACE FUNCTION public.remove_spam_donor_from_admin(
  p_campaign_id text,
  p_identity_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_donations jsonb;
  v_marked_donations jsonb;
  v_removed_ids jsonb;
BEGIN
  SELECT donations
  INTO v_donations
  FROM public.campus_fund
  WHERE id = 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campus fund record not found';
  END IF;

  PERFORM 1
  FROM public.donation_rate_limits
  WHERE campaign_id = p_campaign_id
    AND identity_hash = p_identity_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false, 'removedDonationIds', '[]'::jsonb);
  END IF;

  SELECT
    COALESCE(
      jsonb_agg(
        CASE
          WHEN item.donation->>'campaignId' = p_campaign_id
            AND item.donation->>'rateLimitIdentityHash' = p_identity_hash
          THEN jsonb_set(item.donation, '{status}', to_jsonb('removed_spam'::text), true)
          ELSE item.donation
        END
        ORDER BY item.ordinality
      ),
      '[]'::jsonb
    ),
    COALESCE(
      jsonb_agg(to_jsonb(item.donation->>'id') ORDER BY item.ordinality) FILTER (
        WHERE item.donation->>'campaignId' = p_campaign_id
          AND item.donation->>'rateLimitIdentityHash' = p_identity_hash
      ),
      '[]'::jsonb
    )
  INTO v_marked_donations, v_removed_ids
  FROM jsonb_array_elements(COALESCE(v_donations, '[]'::jsonb))
    WITH ORDINALITY AS item(donation, ordinality);

  UPDATE public.campus_fund
  SET donations = v_marked_donations
  WHERE id = 1;

  UPDATE public.donation_rate_limits
  SET removed_from_admin = true,
      updated_at = clock_timestamp()
  WHERE campaign_id = p_campaign_id
    AND identity_hash = p_identity_hash;

  RETURN jsonb_build_object('found', true, 'removedDonationIds', v_removed_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.remove_spam_donor_from_admin(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_spam_donor_from_admin(text, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remove_spam_donor_from_admin(text, text) TO service_role;
