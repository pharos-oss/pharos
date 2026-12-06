BEGIN;
SELECT plan(2);
SELECT ok(1 + 1 = 2, 'Ambiente pgTAP operativo');
SELECT has_schema('public', 'Schema public presente');
SELECT * FROM finish();
ROLLBACK;