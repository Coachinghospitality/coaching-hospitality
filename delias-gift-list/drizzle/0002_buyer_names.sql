ALTER TABLE reservations ADD COLUMN buyer_name TEXT;
--> statement-breakpoint
ALTER TABLE reservations ADD COLUMN gift_name TEXT;
--> statement-breakpoint
CREATE VIEW organiser_gifts AS
SELECT buyer_name AS buyer, COALESCE(gift_name, gift_id) AS gift
FROM reservations WHERE locked=1;
