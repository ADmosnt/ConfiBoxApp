import { execFileSync } from "node:child_process";
import { networkInterfaces } from "node:os";
import { BlockList } from "node:net";
import {
  generateKeyPairSync,
  X509Certificate,
  randomBytes,
  createPrivateKey,
} from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

export function setup() {
  const query = `$names=(Get-NetAdapter -Physical | Where-Object Status -eq Up).Name
$private=(Get-NetConnectionProfile | Where-Object NetworkCategory -eq Private).InterfaceAlias
Get-NetIPConfiguration | Where-Object { $_.InterfaceAlias -in $names -and $_.InterfaceAlias -in $private -and $_.IPv4DefaultGateway } | ForEach-Object { $_.IPv4Address.IPAddress }`;
  const physical = execFileSync(
    "powershell.exe",
    ["-NoProfile", "-Command", query],
    { encoding: "utf8" },
  )
    .trim()
    .split(/\s+/);
  const candidates = [];
  for (const [name, list] of Object.entries(networkInterfaces()))
    for (const net of list ?? []) {
      if (net.family !== "IPv4" || net.internal) continue;
      console.log(name, net.cidr);
      if (
        physical.includes(net.address) &&
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(net.address) &&
        (!process.env.LAN_IP || net.address === process.env.LAN_IP)
      )
        candidates.push(net);
    }
  if (candidates.length !== 1)
    throw Error("Selecciona una única IPv4 de red física privada con LAN_IP");
  const { address: ip, cidr } = candidates[0];
  const prefix = Number(cidr?.split("/")[1]);
  if (!(prefix >= 16)) throw Error("Subred demasiado amplia");
  const allowed = new BlockList();
  allowed.addSubnet(ip, prefix);
  const dir = join(process.env.LOCALAPPDATA!, "confiApp-lan", ip);
  mkdirSync(dir, { recursive: true });
  const ssl = join(
    process.env.ProgramFiles!,
    "Git",
    "usr",
    "bin",
    "openssl.exe",
  );
  const run = (args: string[], input?: string) =>
    execFileSync(ssl, args, { cwd: dir, input });
  const key = () =>
    generateKeyPairSync("rsa", { modulusLength: 2048 })
      .privateKey.export({ type: "pkcs8", format: "pem" })
      .toString();
  if (!existsSync(join(dir, "server.pem"))) {
    const ca = randomBytes(32).toString("hex") + "\n";
    writeFileSync(
      join(dir, "issuer.enc"),
      createPrivateKey(key()).export({
        type: "pkcs8",
        format: "pem",
        cipher: "aes-256-cbc",
        passphrase: ca.trim(),
      }),
    );
    run(
      [
        "req",
        "-new",
        "-x509",
        "-key",
        "issuer.enc",
        "-passin",
        "stdin",
        "-days",
        "60",
        "-subj",
        "/CN=confiApp LAN " + ip,
        "-addext",
        "basicConstraints=critical,CA:TRUE,pathlen:0",
        "-addext",
        "keyUsage=critical,keyCertSign,cRLSign",
        "-out",
        "confiApp.crt",
      ],
      ca,
    );
    writeFileSync(join(dir, "server.key"), key());
    run([
      "req",
      "-new",
      "-key",
      "server.key",
      "-subj",
      "/CN=" + ip,
      "-out",
      "request.csr",
    ]);
    writeFileSync(
      join(dir, "extensions.txt"),
      "subjectAltName=IP:" +
        ip +
        "\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n",
    );
    run(
      [
        "x509",
        "-req",
        "-in",
        "request.csr",
        "-CA",
        "confiApp.crt",
        "-CAkey",
        "issuer.enc",
        "-passin",
        "stdin",
        "-days",
        "59",
        "-extfile",
        "extensions.txt",
        "-out",
        "server.pem",
      ],
      ca,
    );
  }
  const cert = readFileSync(join(dir, "server.pem"));
  const leaf = new X509Certificate(cert);
  if (!leaf.checkIP(ip) || Date.parse(leaf.validTo) < Date.now())
    throw Error("Certificado vencido o IP incorrecta");
  const url = "https://" + ip + ":4180/";
  console.log(
    "Acceso:",
    url,
    "\nArchivos:",
    dir,
    "\nCA SHA256:",
    new X509Certificate(readFileSync(join(dir, "confiApp.crt"))).fingerprint256,
  );
  try {
    const req = createRequire(import.meta.url);
    const QR = req(
      join(
        process.env.npm_execpath!,
        "../../node_modules/qrcode-terminal/vendor/QRCode",
      ),
    );
    const qr = new QR(-1, 1);
    qr.addData(url);
    qr.make();
    const size = qr.getModuleCount();
    let svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="396" height="396" viewBox="-4 -4 ' +
      (size + 8) +
      " " +
      (size + 8) +
      '" shape-rendering="crispEdges"><rect x="-4" y="-4" width="100%" height="100%" fill="white"/>';
    for (let i = 0; i < size; i++)
      for (let j = 0; j < size; j++)
        if (qr.isDark(i, j))
          svg += '<rect x="' + j + '" y="' + i + '" width="1" height="1"/>';
    writeFileSync(join(dir, "acceso.svg"), svg + "</svg>");
  } catch {
    console.log("QR no disponible. Usa la URL.");
  }
  return { ip, allowed, cert, key: readFileSync(join(dir, "server.key")) };
}
