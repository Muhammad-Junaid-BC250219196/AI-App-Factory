// Use only with the temporary preview link produced by the operator's opt-in browser run.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const url = readFileSync(process.argv[2], "utf8");
assert.ok(url.startsWith("https://") && url.endsWith("/"));
const request = async (path, token, data, status = 200) => {
  const response = await fetch(url + "api/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (token || ""),
    },
    body: data ? JSON.stringify(data) : undefined,
    redirect: "error",
  });
  assert.equal(response.status, status, path + " got " + response.status);
  return response.json();
};
const signup = async () => {
  const account = {
    email: crypto.randomUUID() + "@example.invalid",
    password: crypto.randomUUID(),
  };
  const { token } = await request("auth", null, { ...account, register: true });
  assert.ok(token);
  return { account, token };
};
const a = await signup(),
  b = await signup();
const space = (await request("spaces", a.token))[0].id;
const path = "records?space=" + space;
await request(path, null, null, 401);
await request(path, b.token, null, 403);
const access = (permission) =>
  request("members", a.token, { email: b.account.email, space, permission });
await access("Viewer");
assert.equal((await request(path, b.token)).access, "Viewer");
await request("records", b.token, { space }, 403);
await access("Editor");
assert.equal((await request(path, b.token)).access, "Editor");
await access("Remove");
await request(path, b.token, null, 403);
await request("logout", a.token, {});
await request(path, a.token, null, 401);
const { token } = await request("auth", null, a.account);
assert.equal((await request(path, token)).access, "Owner");
console.log(
  "PASS real workspace registration, private routes, tenant isolation, viewer write denial, editor grant, removal, logout revocation, login and role persistence",
);
