import { signToken } from "./jwt.js";
import { getAccessTokenExpiresInForUser } from "./securityPolicy.js";

export function issueAccessToken(user, extra = {}) {
  const sv = Number(user?.sessionVersion ?? 1);
  const payload = { userId: user.id, role: user.role, sv, ...extra };
  const expiresIn = getAccessTokenExpiresInForUser(user);
  return signToken(payload, expiresIn ? { expiresIn } : {});
}
