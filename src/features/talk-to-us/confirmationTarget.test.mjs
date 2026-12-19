import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

test("each released Android app requires matching Firebase and HTTPS confirmation", () => {
  for (const [env, id] of [["dev", "ireps2"], ["test", "ireps-test"], ["live", "ireps-5c3e9"]]) {
    const result = spawnSync(process.execPath, ["--input-type=module", "-e",
      'import cfg from "./app.config.js"; const a=cfg.expo.android; console.log(JSON.stringify([a.package,a.runtimeVersion,a.intentFilters[0].data[0]]))'],
      { env: { ...process.env, APP_ENV: env, EXPO_PUBLIC_APP_ENV: env }, encoding: "utf8" });
    if (!existsSync("./firebase/android/" + env + ".json")) {
      assert.equal(env, "live");
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Missing Android Firebase configuration/);
      continue;
    }
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), ["com.ireps.mobile" + (env === "live" ? "" : "." + env),
      "sdk54-android-sms-confirmation-v3", { scheme: "https", host: id + ".web.app", path: "/confirm-device" }]);
  }
});
