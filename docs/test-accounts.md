# Test accounts

Dummy users for **development databases only**. Never create them in production.

| Role | Email | Company | Sign in at |
|---|---|---|---|
| Platform super-admin | `admin@hujii.test` | none | <http://localhost:5173> |
| Company owner | `owner@testco.test` | Test Company (trial) | <http://localhost:5173> |

## Passwords

Passwords are not written here, because this repository is public. The seed script picks a random one for each account, prints it once and stores only its hash.

```powershell
cd backend
cargo +1.90.0 run --example seed
```

Save the printed passwords in a password manager.

The script leaves existing accounts unchanged and does not print their passwords again.

## Lost a password?

Make a new hash:

```powershell
cargo +1.90.0 run --example hash_password -- "a-new-password"
```

Then run the matching statement in your database's SQL editor:

```sql
-- super-admin
UPDATE super_admins SET password_hash = '<paste the hash>' WHERE email = 'admin@hujii.test';

-- company owner
UPDATE company_admins SET password_hash = '<paste the hash>' WHERE email = 'owner@testco.test';
```

## Employees

Employees have no login. In the console open **People**, add a person, and type the code into the desktop agent. See the [test guide](guide/testing.md).
