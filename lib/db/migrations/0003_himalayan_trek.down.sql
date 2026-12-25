-- Undoes 0003. Deletes every trek registration and payment record: export the CSV first.
BEGIN;
DROP TABLE "trek_payments";
DROP TABLE "trek_registrations";
COMMIT;
