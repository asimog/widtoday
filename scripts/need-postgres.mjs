// Without an address the tests would use the in-memory database and look as if they had passed here.
if (!/^postgres(ql)?:\/\//.test(process.env.TEST_DATABASE_URL ?? "")) {
  console.error("Set TEST_DATABASE_URL to a Postgres server that may create and delete test databases.");
  process.exit(1);
}
