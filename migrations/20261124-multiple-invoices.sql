-- Existing installations: preserve uploads while allowing multiple files per month.
ALTER TABLE uploads DROP INDEX customer_period, ADD UNIQUE KEY customer_period_filename (customer_id, period, filename);
