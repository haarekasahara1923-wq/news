import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockRequireApiUser = vi.fn();
vi.mock("@/lib/auth-guard", () => ({
  requireApiUser: mockRequireApiUser,
}));

const mockGetSignedUrl = vi.fn().mockResolvedValue("https://signed.r2.example/put");
vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: mockGetSignedUrl,
}));

const mockSend = vi.fn();
vi.mock("@aws-sdk/client-s3", () => {
  return {
    S3Client: class {
      send = mockSend;
    },
    PutObjectCommand: class {
      input: unknown;
      constructor(input: unknown) {
        this.input = input;
      }
    },
    HeadObjectCommand: class {
      input: unknown;
      constructor(input: unknown) {
        this.input = input;
      }
    },
    DeleteObjectCommand: class {
      input: unknown;
      constructor(input: unknown) {
        this.input = input;
      }
    },
  };
});

const mockInsertValues = vi.fn();
const mockReturning = vi.fn();
const mockDeleteWhere = vi.fn();
const mockSelectLimit = vi.fn();

vi.mock("@/db", () => ({
  mediaAssets: { id: "id", r2Key: "r2_key", uploadedBy: "uploaded_by" },
  getDb: () => ({
    insert: () => ({
      values: (vals: unknown) => {
        mockInsertValues(vals);
        return { returning: mockReturning };
      },
    }),
    delete: () => ({
      where: mockDeleteWhere,
    }),
    select: () => ({
      from: () => ({
        where: () => ({
          limit: mockSelectLimit,
        }),
      }),
    }),
  }),
}));

describe("Cloudflare R2 Video Upload Flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.R2_ACCOUNT_ID = "test-account";
    process.env.R2_ACCESS_KEY_ID = "test-key";
    process.env.R2_SECRET_ACCESS_KEY = "test-secret";
    process.env.R2_BUCKET_NAME = "myportal-videos";
    process.env.R2_PUBLIC_URL = "https://pub-test.r2.dev";
    process.env.MAX_VIDEO_SIZE_MB = "500";
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
  });

  it("rejects unauthenticated requests to /api/upload/video-url with 401", async () => {
    mockRequireApiUser.mockRejectedValueOnce(new Error("UNAUTHORIZED"));
    const { POST } = await import("@/app/api/upload/video-url/route");

    const req = new Request("http://localhost/api/upload/video-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: "news.mp4",
        fileType: "video/mp4",
        fileSize: 150 * 1024 * 1024,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("generates a presigned PUT URL for a 150 MB video", async () => {
    mockRequireApiUser.mockResolvedValueOnce({ id: "user-123", role: "reporter" });
    const { POST } = await import("@/app/api/upload/video-url/route");

    const req = new Request("http://localhost/api/upload/video-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: "breaking news 150mb.mp4",
        fileType: "video/mp4",
        fileSize: 150 * 1024 * 1024,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.uploadUrl).toBe("https://signed.r2.example/put");
    expect(json.key).toMatch(/^videos\/user-123\/\d+-breaking-news-150mb\.mp4$/);
    expect(json.publicUrl).toBe(`https://pub-test.r2.dev/${json.key}`);
  });

  it("rejects videos exceeding MAX_VIDEO_SIZE_MB (500 MB)", async () => {
    mockRequireApiUser.mockResolvedValueOnce({ id: "user-123", role: "reporter" });
    const { POST } = await import("@/app/api/upload/video-url/route");

    const req = new Request("http://localhost/api/upload/video-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: "huge.mp4",
        fileType: "video/mp4",
        fileSize: 550 * 1024 * 1024,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("blocks claiming another user's video key in /api/upload/video-complete with 403", async () => {
    mockRequireApiUser.mockResolvedValueOnce({ id: "user-123", role: "reporter" });
    const { POST } = await import("@/app/api/upload/video-complete/route");

    const req = new Request("http://localhost/api/upload/video-complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: "videos/other-user/12345-clip.mp4",
        fileName: "clip.mp4",
        mimeType: "video/mp4",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("verifies HeadObject and saves DB record in /api/upload/video-complete", async () => {
    mockRequireApiUser.mockResolvedValueOnce({ id: "user-123", role: "reporter" });
    mockSend.mockResolvedValueOnce({ ContentLength: 150 * 1024 * 1024 });
    mockReturning.mockResolvedValueOnce([
      {
        id: "vid-1",
        originalUrl: "https://pub-test.r2.dev/videos/user-123/12345-clip.mp4",
        r2Key: "videos/user-123/12345-clip.mp4",
        bytes: 150 * 1024 * 1024,
        mimeType: "video/mp4",
        uploadedBy: "user-123",
        createdAt: new Date().toISOString(),
      },
    ]);

    const { POST } = await import("@/app/api/upload/video-complete/route");

    const req = new Request("http://localhost/api/upload/video-complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        key: "videos/user-123/12345-clip.mp4",
        fileName: "clip.mp4",
        mimeType: "video/mp4",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.video.id).toBe("vid-1");
    expect(json.video.size).toBe(150 * 1024 * 1024);
    expect(mockInsertValues).toHaveBeenCalledTimes(1);
  });

  it("deletes DB record and R2 object via DELETE /api/upload/video", async () => {
    mockRequireApiUser.mockResolvedValueOnce({ id: "user-123", role: "reporter" });
    mockSelectLimit.mockResolvedValueOnce([
      {
        id: "11111111-1111-4111-8111-111111111111",
        uploadedBy: "user-123",
        r2Key: "videos/user-123/12345-clip.mp4",
        originalUrl: "https://pub-test.r2.dev/videos/user-123/12345-clip.mp4",
      },
    ]);
    mockSend.mockResolvedValueOnce({});

    const { DELETE } = await import("@/app/api/upload/video/route");
    const req = new Request(
      "http://localhost/api/upload/video?id=11111111-1111-4111-8111-111111111111",
      { method: "DELETE" }
    );

    const res = await DELETE(req);
    expect(res.status).toBe(200);
    expect(mockDeleteWhere).toHaveBeenCalledTimes(1);
    expect(mockSend).toHaveBeenCalledTimes(1);
  });

  it("allows both Cloudinary and R2 public URLs in isAllowedMediaUrl", async () => {
    const { isAllowedMediaUrl } = await import("@/lib/cloudinary");
    expect(
      isAllowedMediaUrl("https://res.cloudinary.com/demo-cloud/image/upload/v1/a.jpg")
    ).toBe(true);
    expect(
      isAllowedMediaUrl("https://pub-test.r2.dev/videos/user-123/clip.mp4")
    ).toBe(true);
    expect(isAllowedMediaUrl("https://evil.example.com/hack.mp4")).toBe(false);
  });
});
