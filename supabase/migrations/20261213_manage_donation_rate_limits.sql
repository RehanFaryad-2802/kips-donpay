ALTER TABLE public.donation_rate_limits
ADD COLUMN IF NOT EXISTS removed_from_admin boolean NOT NULL DEFAULT false;

ALTER TABLE public.donation_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.donation_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.donation_rate_limits TO service_role;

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
  v_donor_name text;
  v_account_name text;
BEGIN
  SELECT donations
  INTO v_donations
  FROM public.campus_fund
  WHERE id = 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campus fund record not found';
  END IF;

  SELECT donor_name, account_name
  INTO v_donor_name, v_account_name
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
            AND regexp_replace(lower(btrim(COALESCE(item.donation->>'donorName', ''))), '[[:space:]]+', ' ', 'g')
              = regexp_replace(lower(btrim(v_donor_name)), '[[:space:]]+', ' ', 'g')
            AND regexp_replace(lower(btrim(COALESCE(item.donation->>'accountName', ''))), '[[:space:]]+', ' ', 'g')
              = regexp_replace(lower(btrim(v_account_name)), '[[:space:]]+', ' ', 'g')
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
          AND regexp_replace(lower(btrim(COALESCE(item.donation->>'donorName', ''))), '[[:space:]]+', ' ', 'g')
            = regexp_replace(lower(btrim(v_donor_name)), '[[:space:]]+', ' ', 'g')
          AND regexp_replace(lower(btrim(COALESCE(item.donation->>'accountName', ''))), '[[:space:]]+', ' ', 'g')
            = regexp_replace(lower(btrim(v_account_name)), '[[:space:]]+', ' ', 'g')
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
