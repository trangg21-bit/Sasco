ALTER TABLE sasco.inventory_audits
  ADD COLUMN giver_signature jsonb,
  ADD COLUMN receiver_signature jsonb;
