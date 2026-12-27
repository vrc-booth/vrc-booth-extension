export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export const readResponseText = async (response: Response): Promise<string> => {
  try {
    const text = await response.text();
    return text || response.statusText;
  } catch {
    return response.statusText;
  }
};

export const normalizeUrl = (value: string) => {
  try {
    const parsed = new URL(value);
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return value.replace(/\/+$/, "");
  }
};

/** Item IDs are global across BOOTH's main-domain, shop, and locale URLs. */
export const readBoothProductLocation = (value: unknown): { id: string; shop: string | null } | null => {
  if (typeof value !== "string") return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.port || url.username || url.password) {
    return null;
  }

  const shop = url.hostname.match(/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.booth\.pm$/)?.[1];
  if (url.hostname !== "booth.pm" && !shop) return null;
  const id = url.pathname.match(/^\/(?:[a-zA-Z]{2}(?:-[a-zA-Z]{2})?\/)?items\/([1-9][0-9]*)\/?$/)?.[1];
  if (!id) return null;
  return { id, shop: shop && shop !== "www" ? shop : null };
};

export const formatDateTime = (value: string) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString("ko-KR", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const formatScore = (value?: number) => {
  if (typeof value !== "number") {
    return "-";
  }

  return value.toFixed(1);
};
