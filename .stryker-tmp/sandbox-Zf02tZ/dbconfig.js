// @ts-nocheck
// One-time MongoDB setup script — run with mongosh before first start.
// Update user/pwd/db to match your .env values before running in production.
use dcchess;
db.createUser({user:"mongouser", pwd:"mongopass", roles: [{role: "readWrite", db: "dcchess"}]});