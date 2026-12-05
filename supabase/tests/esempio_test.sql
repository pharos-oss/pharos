begin;
select plan(1);
select ok(true, 'setup ok');
select * from finish();
rollback;
