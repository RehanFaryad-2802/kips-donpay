CREATE TABLE IF NOT EXISTS public.donation_rate_limits (
  campaign_id text NOT NULL,
  identity_hash text NOT NULL,
  donor_name text NOT NULL,
  account_name text NOT NULL,
  accepted_count integer NOT NULL DEFAULT 0,
  cooldown_ms integer NOT NULL DEFAULT 7200000,
  blocked_until timestamptz,
  rate_limit_exempt boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id, identity_hash)
);

CREATE OR REPLACE FUNCTION public.submit_campaign_donation(
  p_campaign_id text,
  p_identity_hash text,
  p_donor_name text,
  p_account_name text,
  p_donation jsonb,
  p_default_cooldown_ms integer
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

  SELECT *
  INTO v_limit
  FROM public.donation_rate_limits
  WHERE campaign_id = p_campaign_id
    AND identity_hash = p_identity_hash
  FOR UPDATE;

  IF NOT v_limit.rate_limit_exempt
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
  IF NOT v_limit.rate_limit_exempt AND v_next_count >= 3 THEN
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

REVOKE ALL ON FUNCTION public.submit_campaign_donation(text, text, text, text, jsonb, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_campaign_donation(text, text, text, text, jsonb, integer) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_campaign_donation(text, text, text, text, jsonb, integer) TO service_role;
