import crypto from "crypto";

export interface HikDeviceConfig {
  id: string;
  name: string;
  ip: string;
  port: number;
  username: string;
  password: string;
}

interface DigestChallenge {
  realm: string;
  nonce: string;
  qop?: string;
  opaque?: string;
  algorithm?: string;
}

export interface HikEvent {
  employeeNo: string;
  name: string;
  time: string;
  eventType: string;
  direction: string;
  status: "granted" | "denied";
}

export class HikvisionClient {
  private device: HikDeviceConfig;
  private baseUrl: string;

  constructor(device: HikDeviceConfig) {
    this.device = device;
    this.baseUrl = `http://${device.ip}:${device.port}`;
  }

  private parseDigestChallenge(header: string): DigestChallenge {
    return {
      realm: header.match(/realm="([^"]+)"/)?.[1] || "",
      nonce: header.match(/nonce="([^"]+)"/)?.[1] || "",
      qop: header.match(/qop="([^"]+)"/)?.[1],
      opaque: header.match(/opaque="([^"]+)"/)?.[1],
      algorithm: header.match(/algorithm="?([^",\s]+)"?/)?.[1],
    };
  }

  private buildDigestHeader(method: string, uri: string, challenge: DigestChallenge): string {
    const { username, password } = this.device;
    const { realm, nonce, qop, opaque } = challenge;
    const nc = "00000001";
    const cnonce = crypto.randomBytes(8).toString("hex");

    const ha1 = crypto.createHash("md5").update(`${username}:${realm}:${password}`).digest("hex");
    const ha2 = crypto.createHash("md5").update(`${method}:${uri}`).digest("hex");

    let response: string;
    if (qop === "auth" || qop === "auth-int") {
      response = crypto.createHash("md5")
        .update(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
        .digest("hex");
    } else {
      response = crypto.createHash("md5").update(`${ha1}:${nonce}:${ha2}`).digest("hex");
    }

    let header = `Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${uri}", response="${response}"`;
    if (qop) header += `, qop=${qop}, nc=${nc}, cnonce="${cnonce}"`;
    if (opaque) header += `, opaque="${opaque}"`;
    return header;
  }

  private async rawRequest(
    method: string,
    path: string,
    body?: Buffer | string,
    contentType?: string
  ): Promise<{ ok: boolean; status: number; text: string }> {
    const url = `${this.baseUrl}${path}`;

    const makeHeaders = (auth?: string): Record<string, string> => {
      const h: Record<string, string> = {};
      if (auth) h["Authorization"] = auth;
      if (contentType) h["Content-Type"] = contentType;
      return h;
    };

    let res = await fetch(url, {
      method,
      headers: makeHeaders(),
      body: body as any,
      signal: AbortSignal.timeout(8000),
    } as any);

    if (res.status === 401) {
      const wwwAuth = res.headers.get("WWW-Authenticate") || "";
      const challenge = this.parseDigestChallenge(wwwAuth);
      const authHeader = this.buildDigestHeader(method, path, challenge);

      res = await fetch(url, {
        method,
        headers: makeHeaders(authHeader),
        body: body as any,
        signal: AbortSignal.timeout(8000),
      } as any);
    }

    const text = await res.text().catch(() => "");
    return { ok: res.ok, status: res.status, text };
  }

  private async rawRequestBinary(
    method: string,
    path: string,
  ): Promise<{ ok: boolean; status: number; buffer: Buffer; contentType: string }> {
    const url = `${this.baseUrl}${path}`;

    const makeHeaders = (auth?: string): Record<string, string> => {
      const h: Record<string, string> = {};
      if (auth) h["Authorization"] = auth;
      return h;
    };

    let res = await fetch(url, {
      method,
      headers: makeHeaders(),
      signal: AbortSignal.timeout(6000),
    } as any);

    if (res.status === 401) {
      const wwwAuth = res.headers.get("WWW-Authenticate") || "";
      const challenge = this.parseDigestChallenge(wwwAuth);
      const authHeader = this.buildDigestHeader(method, path, challenge);
      res = await fetch(url, {
        method,
        headers: makeHeaders(authHeader),
        signal: AbortSignal.timeout(6000),
      } as any);
    }

    const arrayBuf = await res.arrayBuffer().catch(() => new ArrayBuffer(0));
    const buffer = Buffer.from(arrayBuf);
    const contentType = res.headers.get("Content-Type") || "image/jpeg";
    return { ok: res.ok, status: res.status, buffer, contentType };
  }

  private xml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async getSnapshot(): Promise<{ ok: boolean; buffer: Buffer; contentType: string; message?: string }> {
    try {
      // DS-K1T343MFWX: capture JPEG snapshot from built-in camera
      // Primary endpoint: ISAPI channel picture capture
      const res = await this.rawRequestBinary("GET", "/ISAPI/Streaming/channels/1/picture");
      if (res.ok && res.buffer.length > 0) {
        return { ok: true, buffer: res.buffer, contentType: res.contentType };
      }
      // Fallback: some firmware versions use channel 101
      const res2 = await this.rawRequestBinary("GET", "/ISAPI/Streaming/channels/101/picture");
      if (res2.ok && res2.buffer.length > 0) {
        return { ok: true, buffer: res2.buffer, contentType: res2.contentType };
      }
      return { ok: false, buffer: Buffer.alloc(0), contentType: "image/jpeg", message: `Camera not available (HTTP ${res.status})` };
    } catch (e: any) {
      return { ok: false, buffer: Buffer.alloc(0), contentType: "image/jpeg", message: e.message };
    }
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    try {
      const res = await this.rawRequest("GET", "/ISAPI/System/deviceInfo");
      if (res.ok) {
        const model = res.text.match(/<model>(.*?)<\/model>/)?.[1] || "Unknown";
        const serial = res.text.match(/<serialNumber>(.*?)<\/serialNumber>/)?.[1] || "";
        return { ok: true, message: `${model}${serial ? ` (${serial})` : ""}` };
      }
      return { ok: false, message: `HTTP ${res.status}: ${res.text.substring(0, 100)}` };
    } catch (e: any) {
      return { ok: false, message: e.message || "Connection failed" };
    }
  }

  async addUser(
    employeeNo: string,
    name: string,
    beginTime: string,
    endTime: string
  ): Promise<{ ok: boolean; message: string }> {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<UserInfo>
  <employeeNo>${employeeNo}</employeeNo>
  <name>${this.xml(name)}</name>
  <userType>normal</userType>
  <Valid>
    <enable>true</enable>
    <beginTime>${beginTime}T00:00:00</beginTime>
    <endTime>${endTime}T23:59:59</endTime>
  </Valid>
  <doorRight>1</doorRight>
  <RightPlan>
    <doorNo>1</doorNo>
    <planTemplateNo>1</planTemplateNo>
  </RightPlan>
</UserInfo>`;

    const res = await this.rawRequest("PUT", "/ISAPI/AccessControl/UserInfo/SetUp?format=json", xml, "application/xml");
    return { ok: res.ok, message: res.ok ? "User added" : res.text.substring(0, 200) };
  }

  async deleteUser(employeeNo: string): Promise<{ ok: boolean; message: string }> {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<UserDelCond>
  <EmployeeNoList>
    <employeeNo>${employeeNo}</employeeNo>
  </EmployeeNoList>
</UserDelCond>`;

    const res = await this.rawRequest("PUT", "/ISAPI/AccessControl/UserInfo/Delete?format=json", xml, "application/xml");
    return { ok: res.ok, message: res.ok ? "User deleted" : res.text.substring(0, 200) };
  }

  async uploadFace(employeeNo: string, photoBase64: string): Promise<{ ok: boolean; message: string }> {
    try {
      const base64Data = photoBase64.replace(/^data:image\/\w+;base64,/, "");
      const imgBuffer = Buffer.from(base64Data, "base64");

      const faceXml = `<?xml version="1.0" encoding="UTF-8"?>
<FaceDataRecord>
  <employeeNo>${employeeNo}</employeeNo>
  <faceLibType>blackFD</faceLibType>
  <FDID>1</FDID>
</FaceDataRecord>`;

      const boundary = "----FormBoundary" + crypto.randomBytes(8).toString("hex");
      const CRLF = "\r\n";

      const xmlPart = Buffer.from(
        `--${boundary}${CRLF}Content-Disposition: form-data; name="FaceDataRecord"${CRLF}Content-Type: application/xml${CRLF}${CRLF}${faceXml}${CRLF}`
      );
      const imgHeader = Buffer.from(
        `--${boundary}${CRLF}Content-Disposition: form-data; name="img"; filename="face.jpg"${CRLF}Content-Type: image/jpeg${CRLF}${CRLF}`
      );
      const imgFooter = Buffer.from(`${CRLF}--${boundary}--${CRLF}`);
      const body = Buffer.concat([xmlPart, imgHeader, imgBuffer, imgFooter]);

      const path = "/ISAPI/Intelligent/FDLib/FDSetUp?FDID=1&faceLibType=blackFD";
      const res = await this.rawRequest("PUT", path, body, `multipart/form-data; boundary=${boundary}`);
      return { ok: res.ok, message: res.ok ? "Face enrolled" : res.text.substring(0, 200) };
    } catch (e: any) {
      return { ok: false, message: e.message };
    }
  }

  async userExists(employeeNo: string): Promise<boolean> {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<UserInfoSearchCond>
  <searchID>1</searchID>
  <searchResultPosition>0</searchResultPosition>
  <maxResults>1</maxResults>
  <EmployeeNoList>
    <employeeNo>${employeeNo}</employeeNo>
  </EmployeeNoList>
</UserInfoSearchCond>`;

    const res = await this.rawRequest("POST", "/ISAPI/AccessControl/UserInfo/Search?format=json", xml, "application/xml");
    return res.ok && res.text.includes(`<employeeNo>${employeeNo}</employeeNo>`);
  }

  async remoteUnlock(doorNo = 1): Promise<{ ok: boolean; message: string }> {
    try {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<RemoteControlDoor>\n  <cmd>open</cmd>\n</RemoteControlDoor>`;
      const res = await this.rawRequest("PUT", `/ISAPI/AccessControl/RemoteControl/door/${doorNo}`, xml, "application/xml");
      return { ok: res.ok, message: res.ok ? "Door unlocked" : res.text.substring(0, 200) };
    } catch (e: any) {
      return { ok: false, message: e.message };
    }
  }

  async getRecentEvents(maxResults = 100, hoursBack = 168): Promise<HikEvent[]> {
    const now = new Date();
    const start = new Date(now.getTime() - hoursBack * 60 * 60 * 1000);

    const fmt = (d: Date) => d.toISOString().replace(".", ".000").substring(0, 19) + "Z";

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<AcsEventCond>
  <searchID>${crypto.randomBytes(4).toString("hex")}</searchID>
  <searchResultPosition>0</searchResultPosition>
  <maxResults>${maxResults}</maxResults>
  <major>0</major>
  <minor>0</minor>
  <startTime>${fmt(start)}</startTime>
  <endTime>${fmt(now)}</endTime>
</AcsEventCond>`;

    const res = await this.rawRequest("POST", "/ISAPI/AccessControl/AcsEvent?format=json", xml, "application/xml");
    if (!res.ok) return [];

    try {
      const events: HikEvent[] = [];
      const blocks = [...res.text.matchAll(/<AcsEvent>([\s\S]*?)<\/AcsEvent>/g)];

      for (const match of blocks) {
        const block = match[1];
        const employeeNo =
          block.match(/<employeeNoString>(.*?)<\/employeeNoString>/)?.[1] ||
          block.match(/<cardNo>(.*?)<\/cardNo>/)?.[1] ||
          "";
        const name = block.match(/<name>(.*?)<\/name>/)?.[1] || "";
        const time = block.match(/<time>(.*?)<\/time>/)?.[1] || "";
        const major = parseInt(block.match(/<majorEventType>(.*?)<\/majorEventType>/)?.[1] || "0");
        const minor = parseInt(block.match(/<subEventType>(.*?)<\/subEventType>/)?.[1] || "0");
        const direction = block.match(/<attendanceStatus>(.*?)<\/attendanceStatus>/)?.[1] || "";

        const eventType = major === 5 ? "Access" : major === 1 ? "Alarm" : "Other";
        const status: "granted" | "denied" = minor === 75 || minor === 76 ? "denied" : "granted";

        events.push({ employeeNo, name, time, eventType, direction, status });
      }

      return events.reverse();
    } catch {
      return [];
    }
  }
}

export function createHikClient(device: HikDeviceConfig): HikvisionClient {
  return new HikvisionClient(device);
}
