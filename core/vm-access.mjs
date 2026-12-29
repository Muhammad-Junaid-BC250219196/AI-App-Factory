// Synthetic identities only. This function is run inside the disposable VM.
export async function checkWorkspace(host, token) {
  const expect = async (path, bearer, status, body) => {
    const res = await fetch(host + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + bearer,
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(2500),
    });
    if (res.status !== status)
      throw Error(
        "Access check " +
          path.split("?")[0] +
          " expected " +
          status +
          " got " +
          res.status,
      );
    return res.json();
  };
  const [own] = await expect("spaces", token, 200);
  const email = crypto.randomUUID() + "@example.invalid";
  const other = await expect("auth", "", 200, {
    email,
    password: crypto.randomUUID(),
    register: true,
  });
  const path = "records?space=" + own.id;
  if ((await expect(path, token, 200)).access !== "Owner")
    throw Error("Missing workspace owner");
  await expect(path, "", 401);
  await expect(path, other.token, 403);
  await expect("members", token, 200, {
    space: own.id,
    email,
    permission: "Viewer",
  });
  await expect("records", other.token, 403, { space: own.id });
  await expect("members", token, 200, {
    space: own.id,
    email,
    permission: "Remove",
  });
  await expect(path, other.token, 403);
  await expect("logout", other.token, 200, {});
}
