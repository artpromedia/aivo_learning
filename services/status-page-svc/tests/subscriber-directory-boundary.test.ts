import Fastify from "fastify";
import { expect, it, vi } from "vitest";
import { registerSubscriberRoutes } from "../src/routes/subscribers.js";
import * as repository from "../src/statuspage/repository.js";

it("the directory refuses before reading any target and the public feed still operates", async () => {
  const app = Fastify();
  registerSubscriberRoutes(app);
  const repo = vi.spyOn(repository, "getStatusRepo");
  try {
    for (const role of ["", "MARKETING", "PLATFORM_ADMIN"]) {
      const result = await app.inject({method:"GET",url:"/api/statuspage/subscribers",headers:{"x-actor-role":role}});
      expect(result.statusCode).toBe(403);
      expect(result.json()).toEqual({error:"forbidden",code:"subscriber_directory_restricted"});
    }
    expect(repo).not.toHaveBeenCalled();
    repo.mockReturnValue({listIncidents: async () => []} as unknown as ReturnType<typeof repository.getStatusRepo>);
    const rss = await app.inject({method:"GET",url:"/api/statuspage/rss"});
    expect(rss.statusCode).toBe(200);
    expect(rss.payload).toContain("<rss");
  } finally {
    repo.mockRestore();
    await app.close();
  }
});
