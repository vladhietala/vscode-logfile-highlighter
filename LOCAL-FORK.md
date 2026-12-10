# Log File Highlighter (Custom Timestamps)

Versão local baseada em [Log File Highlighter](https://github.com/emilast/vscode-logfile-highlighter), de emilast. O suporte a timestamps configuráveis reaproveita a contribuição de [mrkriv no PR #748](https://github.com/emilast/vscode-logfile-highlighter/pull/748), commit `d06c9d727cbddf70da93e7225cb4c2cb14723d92`, com ajustes de validação, parsing estrito, fuso horário e formatos que contêm apenas horário. A licença MIT original está preservada em [LICENSE](LICENSE).

## Uso local

O pacote gerado pelo fork se chama **Log File Highlighter (Custom Timestamps)** e tem o identificador `vladhietala.logfilehighlighter-custom-timestamps`. Os formatos abaixo já vêm habilitados no VSIX:

| Exemplo | Formato | Fração de segundo |
| --- | --- | --- |
| `23/10/2026 18:02:47.520` | `DD/MM/YYYY HH:mm:ss.SSS` | 520 milissegundos |
| `23/10/2026;18:02:25:22` | `DD/MM/YYYY;HH:mm:ss:SS` | 22 centésimos = 220 milissegundos |

Abra o arquivo como **Log File**, selecione várias linhas e confira a duração na barra de status e as barras sob os timestamps. `Escape` limpa as barras. Os formatos configuráveis controlam a análise de tempo; as cores do texto continuam sob controle da gramática e de `logFileHighlighter.customPatterns`.

Para instalar, use **Extensions: Install from VSIX...** no VS Code ou execute, na raiz do repositório:

```powershell
code --install-extension .\artifacts\logfilehighlighter-custom-timestamps-4.1.0.vsix --force
```

Desabilite a extensão original `emilast.logfilehighlighter` no ambiente em que usar o fork, para que as duas versões não registrem os mesmos comandos nem desenhem indicadores simultaneamente. A identificação própria permite que o original continue recebendo atualizações sem substituir o pacote local. Após instalar ou atualizar, execute **Developer: Reload Window**.

## Configuração

O arquivo [config/custom-timestamps.json](config/custom-timestamps.json) define os padrões incluídos no pacote local. O manifesto do código-fonte mantém a lista padrão vazia; o script de empacotamento injeta os formatos locais numa cópia temporária. Isso mantém a configuração local separada da implementação genérica e reduz os pontos de conflito com o upstream.

Para substituir os padrões no VS Code, configure:

```json
"logFileHighlighter.customTimestampFormats": [
    {
        "pattern": "\\b\\d{2}/\\d{2}/\\d{4};\\d{2}:\\d{2}:\\d{2}:\\d{2}(?!\\d)",
        "format": "DD/MM/YYYY;HH:mm:ss:SS"
    },
    {
        "pattern": "\\b\\d{2}/\\d{2}/\\d{4} \\d{2}:\\d{2}:\\d{2}\\.\\d{3}(?!\\d)",
        "format": "DD/MM/YYYY HH:mm:ss.SSS"
    }
]
```

As entradas são verificadas em ordem, antes dos parsers internos. A regex deve selecionar somente o timestamp; o `format` descreve esse trecho completo usando a sintaxe do [Moment](https://momentjs.com/docs/#/parsing/string-format/). Se a linha tiver colchetes em volta do timestamp, a regex pode usar lookarounds para selecionar seu conteúdo sem incluir os colchetes no trecho interpretado. O parsing é estrito: data, hora, separadores e fração precisam corresponder ao formato.

Sem um fuso explícito, a data é interpretada no fuso local. Formatos que contêm apenas horário são convertidos para durações desde a meia-noite, sem inventar uma data para os cálculos. A presença de data é inferida pelos tokens de calendário, ignorando literais e escapes; `containsDate: false` permite tratar uma entrada com data parcial como horário. Como no comportamento original, horários sem data não permitem deduzir uma virada de dia.

Grupos de captura não são obrigatórios. Para preservar microssegundos, capture os três dígitos após os milissegundos num grupo chamado `microseconds`, por exemplo `\.\d{3}(?<microseconds>\d{3})`, com o formato `SSSSSS` para a fração. Configurações inválidas geram uma mensagem e não impedem o uso das demais entradas válidas. Alterações da configuração são aplicadas sem recarregar a janela; refaça a seleção para atualizar a análise. Uma lista vazia restaura somente os formatos internos.

## Gerar o VSIX

Use Node.js 22 ou mais recente e npm. Na raiz do repositório:

```powershell
npm ci --ignore-scripts
npm run vsix
```

O primeiro comando instala as versões registradas no `package-lock.json`. `--ignore-scripts` evita o hook legado `preinstall`, que executa `npx npm-force-resolutions` sem uma ferramenta fixada. O build roda os testes, compila com TypeScript, gera o bundle com esbuild e usa `@vscode/vsce` fixado no lockfile para gerar o pacote. O empacotamento local segue o [fluxo oficial do VS Code](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#packaging-extensions).

Os resultados ficam em `artifacts/`, com um arquivo `.sha256` para conferência. A versão acompanha `package.json`. A pasta `.local-build/` guarda as cópias temporárias usadas no empacotamento; ambas as pastas são ignoradas pelo Git. O script altera a identidade e os padrões apenas nessa cópia, preservando o manifesto do repositório.

`npm run unittest` executa a suíte completa em UTC e os testes novos também em `America/Sao_Paulo`. Duas expectativas históricas da suíte original pressupõem ausência de mudança no horário de verão entre 2018 e 2020; por isso a suíte completa usa UTC. Os testes dos formatos personalizados verificam parsing, precedência, centésimos, milissegundos, fuso, virada de data e duração.

Após gerar o pacote, execute `npm run test:local` para conferir sua ativação num Extension Host do VS Code. Esse teste usa um perfil e uma pasta de extensões próprios em `.local-build/`. Também confere a duração exibida pela barra de status, os intervalos enviados ao editor para os indicadores de 0%, 50% e 100% e a atualização da configuração. No Windows, usa a instalação padrão do VS Code em `%LOCALAPPDATA%`; para outra instalação, defina `VSCODE_EXECUTABLE` com o caminho do executável. Em outros sistemas, essa variável permite usar o VS Code instalado; sem ela, a ferramenta de testes baixa uma cópia.

## Receber atualizações do original

Os remotes são `origin` para o fork e `upstream` para o original. A branch `custom-timestamps` concentra a adaptação. Preserve suas alterações em commits antes de atualizar; o script interrompe a execução se houver alterações em arquivos rastreados ou no stage.

```powershell
git switch custom-timestamps
.\scripts\Update-Upstream.ps1
```

O script busca `upstream/master`, faz merge na branch `custom-timestamps`, reinstala as dependências do lockfile, gera o VSIX e roda a verificação no Extension Host isolado. Ele mantém os commits do fork e não faz push nem instala a extensão no perfil pessoal.

Se houver conflito, a execução para no merge. Use `git status`, resolva os arquivos, marque os arquivos resolvidos com `git add` e conclua com `git commit`. Depois execute `npm ci --ignore-scripts`, `npm run vsix` e `npm run test:local`. Para cancelar somente esse merge, use `git merge --abort`. Conflitos futuros podem exigir adaptação de código: o fluxo preserva o histórico, mas os testes e a revisão continuam necessários.

Antes de instalar uma atualização, confira os dois formatos da tabela e uma seleção que atravesse a meia-noite. A instalação local, a publicação do fork no GitHub e uma eventual contribuição ao original são etapas independentes.
