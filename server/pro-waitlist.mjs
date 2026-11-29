import { z } from "zod";
export function installProWaitlist({ app, db, wrap, limit }) {
  const own = async (uid) => {
    const user = await db
      .prepare("SELECT email FROM users WHERE id=?")
      .get(uid);
    if (!user?.email)
      throw Object.assign(
        new Error("Create a free account or sign in to join the Pro waitlist."),
        { status: 403, code: "plan_account_required" },
      );
    return user;
  };
  const status = async (uid) => {
    const row = await db
      .prepare("SELECT created_at FROM pro_waitlist WHERE user_id=?")
      .get(uid);
    return { joined: !!row, joinedAt: row?.created_at || null };
  };
  app.get(
    "/api/pro/waitlist",
    wrap(async (req, res) =>
      res.set("Cache-Control", "no-store").json(await status(req.userId)),
    ),
  );
  app.post(
    "/api/pro/waitlist",
    wrap(async (req, res) => {
      z.object({})
        .strict()
        .parse(req.body || {});
      await own(req.userId);
      await limit(`pro-waitlist:${req.userId}`, 10, 60000);
      await db
        .prepare(
          "INSERT INTO pro_waitlist(user_id,created_at) VALUES(?,?) ON CONFLICT(user_id) DO NOTHING",
        )
        .run(req.userId, new Date().toISOString());
      res.set("Cache-Control", "no-store").json(await status(req.userId));
    }),
  );
  app.delete(
    "/api/pro/waitlist",
    wrap(async (req, res) => {
      z.object({})
        .strict()
        .parse(req.body || {});
      await own(req.userId);
      await db
        .prepare("DELETE FROM pro_waitlist WHERE user_id=?")
        .run(req.userId);
      res
        .set("Cache-Control", "no-store")
        .json({ joined: false, joinedAt: null });
    }),
  );
}
