export function getErrorMessage(data: unknown): string {
  if (typeof data !== "object" || data === null || !("detail" in data)) {
    return "The request could not be completed.";
  }

  if (typeof data.detail === "string") {
    return data.detail;
  }

  if (Array.isArray(data.detail)) {
    const messages = data.detail.flatMap((item: unknown) => {
      if (
        typeof item === "object" &&
        item !== null &&
        "msg" in item &&
        typeof item.msg === "string"
      ) {
        return [item.msg];
      }

      return [];
    });

    if (messages.length > 0) {
      return messages.join(" ");
    }
  }

  return "The request could not be completed.";
}

async function sendJson(
  path: string,
  payload: unknown,
  method: "POST" | "PATCH",
): Promise<unknown> {
  let response: Response;

  try {
    response = await fetch(path, {
      method,
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      "Unable to connect. Refresh the current data before retrying a change.",
    );
  }

  let data: unknown;

  try {
    data = await response.json();
  } catch {
    throw new Error(
      "The server returned an unexpected response. " +
        "Refresh the current data before retrying.",
    );
  }

  if (!response.ok) {
    throw new Error(getErrorMessage(data));
  }

  return data;
}

export async function postJson(
  path: string,
  payload: unknown,
): Promise<unknown> {
  return sendJson(path, payload, "POST");
}

export async function patchJson(
  path: string,
  payload: unknown,
): Promise<unknown> {
  return sendJson(path, payload, "PATCH");
}
