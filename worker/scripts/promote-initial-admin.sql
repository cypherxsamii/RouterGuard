-- One-time, owner-approved promotion of an already registered and verified account.
-- Run only after a remote D1 backup. This script does not create users or credentials.
UPDATE "user"
SET role = 'admin'
WHERE lower(email) = lower('cypherxsamii@gmail.com')
  AND "emailVerified" = 1
  AND (role = 'user' OR role IS NULL);

SELECT changes() AS promoted_rows;
