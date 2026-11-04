---
description: Separa mudanças por assunto e cria commits com mensagens e justificativas em inglês
agent: build
---

Estado atual:
!`git status --short`

Mudanças fora do índice:
!`git diff -- . ":(exclude).opencode/logs/session.jsonl" ":(exclude)REFERENCES.md"`

Mudanças já no índice:
!`git diff --cached -- . ":(exclude).opencode/logs/session.jsonl" ":(exclude)REFERENCES.md"`

Histórico para seguir o padrão das mensagens:
!`git log --oneline -15`

Crie um commit por assunto, seguindo esta ordem:

1. Confira `git status`, `git diff` e `git diff --cached`. Leia também os arquivos novos que ainda não aparecem no diff. Respeite as instruções do repositório. Se não houver mudanças elegíveis, informe isso e encerre.
2. Agrupe as mudanças pela razão de existir, mantendo implementação e testes relacionados no mesmo assunto. Se um mesmo arquivo contiver dois assuntos, pergunte ao usuário como separá-los e aguarde a resposta antes de preparar o índice ou criar qualquer commit. Não misture os assuntos nem escolha uma divisão de trechos por conta própria.
3. Mostre o plano completo antes de executar: ordem dos commits, arquivos de cada um, comandos `git add` previstos, título e corpo de cada mensagem e verificações necessárias. Os títulos e corpos devem ser em inglês. Siga o estilo de `git log --oneline -15`, usando `type(scope): summary` com escopo opcional, resumo no imperativo e sem ponto final. O corpo deve explicar o porquê da mudança, não apenas repetir os arquivos alterados. Quando não houver ambiguidade, execute o plano apresentado.
4. Execute as verificações exigidas pelo repositório. Prepare cada commit com `git add -- caminho/do/arquivo outro/arquivo`, sempre enumerando arquivos explicitamente. Nunca use `git add .`, `git add -A`, `git add --all`, curingas ou diretórios. Antes de cada commit, confira `git diff --cached --name-only`, `git diff --cached` e `git diff --cached --check`: o índice deve conter apenas o assunto planejado. Se já houver mudanças staged fora desse assunto, pergunte como tratá-las antes de continuar. Crie o commit com o título e um corpo explicando a motivação.
5. Confira os arquivos de cada commit criado e o `git status` final. Informe hashes, títulos, verificações executadas e mudanças que ainda ficaram pendentes.

Regras obrigatórias:

- Nunca inclua `.opencode/logs/session.jsonl` nem `REFERENCES.md` em nenhum commit. Não edite esses arquivos. Se algum deles já estiver staged, pare e peça que seja retirado do índice antes de continuar.
- Preserve mudanças do usuário e não altere código para facilitar a divisão dos commits.
- Se uma verificação ou hook falhar, mostre o comando e a causa antes de prosseguir; não pule hooks nem use `--amend`.
- Não faça push.
