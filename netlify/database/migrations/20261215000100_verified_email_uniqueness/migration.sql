-- Unverified addresses cannot reserve someone else's email. Existing verified
-- conflicts must be reviewed before deployment, never reassigned by migration.
CREATE UNIQUE INDEX identity_accounts_verified_email_idx
  ON identity_accounts (nullif(lower(regexp_replace(email, '^[[:space:]]+|[[:space:]]+$', '', 'g')), ''))
  WHERE email_verified;
