import crypto from "node:crypto";

import { cutil } from "@ghasemkiani/base";
import { Inputter } from "@ghasemkiani/io";

const signer = {
  defaultPrefsSigner: {
    signingKey: null,
  },
  get signingKey() {
    if (cutil.na(this.prefs.signingKey)) {
      this.prefs.signingKey = crypto.randomBytes(32).toString("hex");
    }
    return this.prefs.signingKey;
  },
  set signingKey(signingKey) {
    if (Buffer.isBuffer(signingKey)) {
      this.prefs.signingKey = signingKey.toString("hex");
    } else {
      this.prefs.signingKey = signingKey;
    }
  },
  synthesizeSigningData(params) {
    const entries = params instanceof URLSearchParams
      ? [...params.entries()]
      : Object.entries(params || {}).flatMap(([k, v]) => {
        if (v === undefined || v === null) return [];
        const val = typeof v === "object" ? JSON.stringify(v) : String(v);
        return [[String(k), val]];
      });

    const searchParams = new URLSearchParams(entries);
    searchParams.sort();
    return searchParams.toString();
  },

  createHmac(params) {
    const app = this;
    const { signingKey } = app;
    if (!signingKey) {
      throw new Error("Missing signingKey");
    }
    const data = app.synthesizeSigningData(params);
    return crypto
      .createHmac("sha256", signingKey)
      .update(`v1:${data}`)
      .digest("hex");
  },
  verifyHmac(mac, params) {
    const app = this;
    if (typeof mac !== "string" || !/^[0-9a-f]{64}$/i.test(mac)) {
      return false;
    }
    try {
      const expectedHex = app.createHmac(params);
      const actual = Buffer.from(mac.toLowerCase(), "hex");
      const expected = Buffer.from(expectedHex, "hex");
      if (actual.length !== expected.length || actual.length === 0) {
        return false;
      }
      return crypto.timingSafeEqual(actual, expected);
    } catch {
      return false;
    }
  },
  async toDefineInitOptionsSigner() {
    let app = this;
    app.commander.option(
      "--set-signing-key <signingKey>",
      "set signing key persistently (set to empty string to remove current value; prefer stdin/env to avoid shell history leaks)",
    );
    app.commander.command("reveal-signing-key")
      .alias("rsk")
      .description("reveal the app's signing key")
      .option(
        "-y, --yes",
        "do not ask for confirmation when revealing the signing key",
      )
      .action(async ({ yes }) => {
        return app.sub("run", async () => {
          await app.toRevealSigningKey({ yes });
        });
      });
  },
  async toApplyInitOptionsSigner() {
    let app = this;
    let opts = app.commander.opts();
    if (!cutil.isNil(opts.setSigningKey)) {
      app.signingKey = cutil.na(opts.setSigningKey) ? null : opts.setSigningKey;
    }
  },
  async toRevealSigningKey({ yes }) {
    let app = this;
    yes ||= await Inputter.toConfirm(
      "Are you sure you want to reveal the signing key of the application?",
    );
    if (yes) {
      console.log(`the app's signing key: ${app.signingKey}`);
    }
  },
};

export { signer };
