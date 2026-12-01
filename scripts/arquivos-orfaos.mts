/**
 * Encontra arquivos orfaos: existem no storage e nao no banco.
 *
 * Como orfao aparece: o banco e o storage sao sistemas separados e nao ha
 * transacao entre eles. Um erro de rede entre apagar a linha e apagar o objeto,
 * um processo derrubado no meio da anonimizacao, um bucket restaurado de backup
 * — em qualquer um desses casos sobram bytes sem dono.
 *
 * Orfao nao e lixo comum: e foto de crianca em contexto de saude que o sistema
 * ja considera apagada. Esta rotina existe para que "apagado" seja verdade.
 *
 * Uso:
 *   npm run arquivos:orfaos            lista, nao apaga
 *   npm run arquivos:orfaos -- --apagar
 *
 * O padrao e so listar. Apagar em cima de um banco errado destruiria arquivo
 * bom, entao a acao destrutiva exige a flag.
 */

import { listarTodasAsChaves } from "@/dados/arquivo";
import { encerrarPool } from "@/dados/conexao";
import { obterArmazenamento } from "@/lib/armazenamento";

const apagar = process.argv.includes("--apagar");

const armazenamento = obterArmazenamento();

// Storage ANTES do banco. O upload grava a linha antes do arquivo, entao todo
// arquivo listado aqui ja tem linha quando o banco for lido logo abaixo. Na
// ordem inversa, uma foto enviada entre as duas leituras pareceria orfa e
// seria apagada viva com --apagar.
const noStorage: string[] = [];
for await (const chave of armazenamento.listarChaves()) noStorage.push(chave);

// O banco e a fonte da verdade sobre o que deve existir.
const conhecidas = new Set((await listarTodasAsChaves()).map((linha) => linha.chave));
console.log(`banco: ${conhecidas.size} arquivo(s) registrado(s)`);

const totalNoStorage = noStorage.length;
const orfaos = noStorage.filter((chave) => !conhecidas.has(chave));

console.log(`storage: ${totalNoStorage} arquivo(s)`);
console.log(`orfaos: ${orfaos.length}`);

for (const chave of orfaos) {
  if (apagar) {
    await armazenamento.apagar(chave);
    console.log(`apagado ${chave}`);
  } else {
    console.log(`orfao   ${chave}`);
  }
}

if (orfaos.length > 0 && !apagar) {
  console.log("\nrode de novo com --apagar para remover.");
}

// O caso inverso tambem importa, e nao se resolve apagando: linha no banco sem
// arquivo no storage e uma foto que a tela vai tentar mostrar e nao vai achar.
const presentesNoStorage = totalNoStorage - orfaos.length;
if (presentesNoStorage < conhecidas.size) {
  console.log(
    `\nATENCAO: ${conhecidas.size - presentesNoStorage} linha(s) do banco apontam para arquivo` +
      " que nao esta no storage. Isto nao se corrige apagando.",
  );
}

await encerrarPool();
