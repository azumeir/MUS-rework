-- Points existing products at the pictures in Frontend/public/assets/merch.
-- Only rows still using the supplier's retired image address are changed.
BEGIN;

UPDATE merch_products AS p
SET image_url = v.image_url, updated_at = NOW()
FROM (VALUES
  ('MU-FLASK-750ML', '/assets/merch/varsity-vacuum-bottle-500ml.webp'),
  ('MU-NOTEBOOK-A5', '/assets/merch/a5-notebook-140-pages-red.webp'),
  ('MU-500ML-VACUUM-BOT-1', '/assets/merch/varsity-vacuum-bottle-500ml.webp'),
  ('MU-RIVIERA-KEYTAG-W-2', '/assets/merch/riviera-keytag-white-red.webp'),
  ('MU-LANYARD-POLY-RIB-3', '/assets/merch/ribbed-lanyard-red.webp'),
  ('MU-A5-NOTEBOOK-RED-4', '/assets/merch/a5-notebook-140-pages-red.webp'),
  ('MU-A4-NOTEBOOK-RED-5', '/assets/merch/a4-notebook-140-pages-red.webp'),
  ('MU-RED-CASCADE-COFF-6', '/assets/merch/cascade-coffee-cup-320ml-red.webp'),
  ('MU-RED-NAPIER-7', '/assets/merch/napier-pen-red.webp'),
  ('MU-BLACK-NAPIER-PEN-8', '/assets/merch/napier-pen-black.webp'),
  ('MU-LAPEL-PIN-9', NULL),
  ('MU-CREW-SWEATSHIRT-10', '/assets/merch/mens-crew-sweatshirt-grey.webp'),
  ('MU-BLACK-POLYESTER-11', '/assets/merch/ribbed-lanyard-black.webp'),
  ('MU-FORENSICS-T-SHIR-12', '/assets/merch/womens-forensics-t-shirt.webp'),
  ('MU-BRANDED-UMBRELLA-13', '/assets/merch/umbrella.webp'),
  ('MU-RED-LADIES-TSHIR-14', '/assets/merch/womens-t-shirt-red.webp'),
  ('MU-GENEVA-SOFT-SHEL-15', '/assets/merch/softshell-jacket-black-ladies.webp'),
  ('MU-HOODIE-BLACK-LAR-16', '/assets/merch/womens-large-logo-hoodie-black.webp'),
  ('MU-HOODIE-LARGE-LOG-19', '/assets/merch/mens-large-logo-hoodie-grey-white.webp'),
  ('MU-ZIP-HOODIE-RED-L-20', '/assets/merch/womens-zip-hoodie-red.webp'),
  ('MU-ZIP-HOODIE-BLACK-23', '/assets/merch/mens-zip-hoodie-black.webp'),
  ('MU-ZIP-HOODIE-BLACK-24', '/assets/merch/womens-zip-hoodie-black.webp'),
  ('MU-GREY-HOODIE-MENS-26', '/assets/merch/mens-hoodie-grey.webp'),
  ('MU-HOODIE-GREY-WHIT-27', '/assets/merch/womens-large-logo-hoodie-grey-white.webp'),
  ('MU-HOODIE-LARGE-LOG-28', '/assets/merch/womens-large-logo-hoodie-red.webp'),
  ('MU-RED-HOODIE-LADIE-29', '/assets/merch/womens-hoodie-red.webp'),
  ('MU-MONTEREY-FULL-ZI-31', '/assets/merch/monterey-brandmark-full-zip-black.webp'),
  ('MU-VICTORY-FALLS-TE-32', '/assets/merch/evolution-t-shirt-maroon.webp'),
  ('MU-VICTORY-FALLS-TE-33', '/assets/merch/1975-t-shirt-maroon.webp'),
  ('MU-JERSEY-SLUB-S-S-34', '/assets/merch/short-sleeve-top-washed-white.webp'),
  ('MU-TRI-FLEX-TRAPEZE-35', '/assets/merch/trapeze-tank-brandmark-ivory.webp'),
  ('MU-TRI-FLEX-TRAPEZE-36', '/assets/merch/trapeze-tank-evolution-dusty-rose.webp'),
  ('MU-TRI-FLEX-TRAPEZE-37', '/assets/merch/trapeze-tank-1st-brochure-ivory.webp'),
  ('MU-1991-WOMEN-S-HOO-38', '/assets/merch/womens-brandmark-hoodie-white.webp'),
  ('MU-1991-WOMEN-S-HOO-39', '/assets/merch/womens-evolution-hoodie-white.webp'),
  ('MU-VICTORY-FALLS-TE-40', '/assets/merch/heritage-t-shirt-var-slate.webp'),
  ('MU-VICTORY-FALLS-TE-41', '/assets/merch/wordmark-t-shirt-garnet.webp'),
  ('MU-VICTORY-FALLS-TE-42', '/assets/merch/heritage-t-shirt-garnet.webp'),
  ('MU-VICTORY-FALLS-TE-43', '/assets/merch/evolution-t-shirt-garnet.webp'),
  ('MU-ALL-AMERICAN-TEE-44', '/assets/merch/brandmark-t-shirt-black.webp'),
  ('MU-MURDOCH-UNIVERSI-45', '/assets/merch/eza-cap-cardinal.webp'),
  ('MU-LADIES-HEALTH-AM-48', '/assets/merch/health-physical-education-ladies-polo-black-white.webp'),
  ('MU-HEALTH-AND-PHYSI-51', '/assets/merch/health-and-physical-education-polo-black-grey-unisex.webp'),
  ('MU-HEALTH-AND-PHYSI-52', '/assets/merch/health-and-physical-education-polo-black-grey-ladies.webp'),
  ('MU-SPORT-AND-EXERCI-53', '/assets/merch/sport-and-exercise-science-polo-unisex.webp'),
  ('MU-SPORT-AND-EXERCI-54', '/assets/merch/sport-and-exercise-science-ladies.webp'),
  ('MU-POLO-BLACK-RED-U-55', '/assets/merch/school-of-education-polo-black-red-unisex.webp'),
  ('MU-NURSING-POLO-MAL-56', '/assets/merch/nursing-polo-male.webp'),
  ('MU-NURSING-POLO-LAD-57', '/assets/merch/nursing-polo-ladies.webp'),
  ('MU-FORENSICS-POLO-M-58', '/assets/merch/forensics-polo-mens.webp'),
  ('MU-FORENSICS-POLO-L-59', '/assets/merch/forensics-polo-ladies.webp'),
  ('MU-LADIES-HEALTH-AM-60', '/assets/merch/health-physical-education-ladies-polo-black-red.webp'),
  ('MU-A5-NOTEBOOK-RED--4', '/assets/merch/a5-notebook-140-pages-red.webp'),
  ('MU-A4-NOTEBOOK-RED--5', '/assets/merch/a4-notebook-140-pages-red.webp'),
  ('MU-ZIP-HOODIE-BLAC-23', '/assets/merch/mens-zip-hoodie-black.webp'),
  ('MU-MONTEREY-FULL-Z-31', '/assets/merch/monterey-brandmark-full-zip-black.webp'),
  ('MU-TRI-FLEX-TRAPEZ-36', '/assets/merch/trapeze-tank-evolution-dusty-rose.webp'),
  ('MU-TRI-FLEX-TRAPEZ-37', '/assets/merch/trapeze-tank-1st-brochure-ivory.webp'),
  ('MU-VICTORY-FALLS-T-40', '/assets/merch/heritage-t-shirt-var-slate.webp'),
  ('MU-VICTORY-FALLS-T-41', '/assets/merch/wordmark-t-shirt-garnet.webp'),
  ('MU-ALL-AMERICAN-TE-44', '/assets/merch/brandmark-t-shirt-black.webp'),
  ('MU-CARDINAL-EZA-CAP-45', '/assets/merch/eza-cap-cardinal.webp'),
  ('MU-LADIES-HEALTH-P-60', '/assets/merch/health-physical-education-ladies-polo-black-red.webp'),
  ('MU-HOODIE-CRIMSON', '/assets/merch/mens-zip-hoodie-black.webp'),
  ('MU-TSHIRT-CLASSIC', '/assets/merch/health-physical-education-ladies-polo-black-red.webp')
) AS v (sku, image_url)
WHERE p.sku = v.sku
  AND p.image_url LIKE 'https://cdn.theschoollocker.com.au/%';

-- Hides repeated listings. Rows are kept so past orders still show their items.
-- A repeat is hidden only when the listing it duplicates is on sale.
UPDATE merch_products AS p
SET is_active = FALSE, updated_at = NOW()
FROM (VALUES
  ('MU-FLASK-750ML', 'MU-500ML-VACUUM-BOT-1'),
  ('MU-NOTEBOOK-A5', 'MU-A5-NOTEBOOK-RED-4'),
  ('MU-A5-NOTEBOOK-RED--4', 'MU-A5-NOTEBOOK-RED-4'),
  ('MU-A4-NOTEBOOK-RED--5', 'MU-A4-NOTEBOOK-RED-5'),
  ('MU-ZIP-HOODIE-BLAC-23', 'MU-ZIP-HOODIE-BLACK-23'),
  ('MU-MONTEREY-FULL-ZI-31', 'MU-MONTEREY-FULL-Z-31'),
  ('MU-TRI-FLEX-TRAPEZE-36', 'MU-TRI-FLEX-TRAPEZ-36'),
  ('MU-TRI-FLEX-TRAPEZE-37', 'MU-TRI-FLEX-TRAPEZ-37'),
  ('MU-VICTORY-FALLS-TE-40', 'MU-VICTORY-FALLS-T-40'),
  ('MU-VICTORY-FALLS-TE-41', 'MU-VICTORY-FALLS-T-41'),
  ('MU-ALL-AMERICAN-TEE-44', 'MU-ALL-AMERICAN-TE-44'),
  ('MU-MURDOCH-UNIVERSI-45', 'MU-CARDINAL-EZA-CAP-45'),
  ('MU-LADIES-HEALTH-AM-60', 'MU-LADIES-HEALTH-P-60'),
  ('MU-HOODIE-CRIMSON', 'MU-ZIP-HOODIE-BLACK-23'),
  ('MU-TSHIRT-CLASSIC', 'MU-LADIES-HEALTH-P-60')
) AS d (sku, keep_sku)
JOIN merch_products AS kept ON kept.sku = d.keep_sku AND kept.is_active
WHERE p.sku = d.sku
  AND p.is_active;

COMMIT;
