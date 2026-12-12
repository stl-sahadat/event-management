import { Test } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { AppModule } from "../../app.module";

describe("CircularFeatureFlag (/circulars/_flag)", () => {
  let app: INestApplication;
  let baseUrl = "";
  const origFlag = process.env.ENABLE_DISTRICT_CIRCULARS;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    await app.listen(0);
    baseUrl = await app.getUrl();
  });

  afterEach(() => {
    if (origFlag === undefined) {
      delete process.env.ENABLE_DISTRICT_CIRCULARS;
    } else {
      process.env.ENABLE_DISTRICT_CIRCULARS = origFlag;
    }
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it("returns 404 when ENABLE_DISTRICT_CIRCULARS is unset or false", async () => {
    delete process.env.ENABLE_DISTRICT_CIRCULARS;
    const r1 = await fetch(`${baseUrl}/circulars/_flag`);
    expect(r1.status).toBe(404);

    process.env.ENABLE_DISTRICT_CIRCULARS = "false";
    const r2 = await fetch(`${baseUrl}/circulars/_flag`);
    expect(r2.status).toBe(404);
  });

  it("returns 200 when ENABLE_DISTRICT_CIRCULARS is true", async () => {
    process.env.ENABLE_DISTRICT_CIRCULARS = "true";
    const res = await fetch(`${baseUrl}/circulars/_flag`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ enabled: true });
  });
});
