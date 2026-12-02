// Inicia o Vitest com a letra do drive em maiusculo. O terminal do VS Code no
// Windows abre em "c:\...", o Node resolve modulos em "C:\..." e o Vitest acaba
// carregando duas copias de si mesmo: todo teste falha com "failed to find the
// runner". Normalizar dentro do vitest.config nao adianta, ele ja carregou.
import { spawnSync } from "node:child_process";

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const resultado = spawnSync(process.execPath, [`${cwd}/node_modules/vitest/vitest.mjs`, ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
});
process.exit(resultado.status ?? 1);
