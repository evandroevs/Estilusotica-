# Plataforma da agência (EVS)

A dash da Estilus virou a plataforma da agência: várias empresas, com tarefas,
agenda e mapas mentais, além das telas de métricas que já existiam.

Branch: `plataforma-agencia`.

## Como está organizado

| Área | Rotas | O que é |
|---|---|---|
| Agência | `/`, `/tarefas`, `/agenda`, `/mapas`, `/mapas/:id`, `/empresas` | Vale para todas as empresas do usuário |
| Empresa | `/painel`, `/top-criativos`, `/trackeamento`, `/conexoes` | Telas de métricas; seguem a empresa aberta na barra lateral |

- **Empresa = workspace.** A empresa ativa vai no header `x-workspace-id`, agora
  injetado a cada request (`src/lib/supabase.js`). Trocar de empresa não recarrega
  mais a página: `src/lib/workspace.js` descarta o cache das telas de métricas e o
  `EscopoEmpresa` (`src/App.jsx`) remonta a árvore.
- **Consultas da agência** usam chaves do React Query começando em `"ag"` e pedem
  dados de outra empresa com `.setHeader("x-workspace-id", id)` no próprio request
  (`src/lib/plataforma/empresas.js`).
- **Visual:** tema claro por padrão (`src/index.css`), destaque índigo e degradê da
  marca. As telas antigas herdam o tema pelas variáveis `--c-gray-*` / `--c-accent`.
  Classes das telas novas: `.surface`, `.b`, `.field`, `.seg`, `.sheet`, `.t-*`.

## Dados: três modos

`src/lib/plataforma/repo.js` escolhe sozinho onde guardar tarefas, reuniões,
mapas, perfis e empresas novas:

- **banco**: as tabelas da migration `0014_plataforma_agencia.sql` existem.
  É o destino final, com RLS por empresa.
- **conta**: as tabelas ainda não existem, mas há usuário logado. Cada item
  vira uma linha da tabela `config` (que já existia), com a chave
  `evs:<tabela>:<id>` e o item inteiro em `valor`. Fica salvo na conta e
  aparece em qualquer navegador. Provisório: sai quando a 0014 for aplicada.
- **local**: sem tabelas e sem login. Fica no `localStorage` (chaves `evs:*`).

`src/lib/plataforma/rascunhos.js` leva os dados para o melhor lugar disponível
a cada abertura: do navegador para a conta e, quando as tabelas existirem, do
navegador e da conta para as tabelas. Por item vale a versão mais nova, e o
navegador só é limpo depois de tudo gravado (fica uma cópia em
`evs:copia-dos-rascunhos`).

Uma empresa criada antes da 0014 é um "rascunho" (id `local-…`): tem tarefas,
agenda e mapas, mas ainda não é um workspace, então não tem métricas nem
conexões. A migração para as tabelas cria o workspace e troca os ids.

O editor de mapa guarda no navegador a mudança que ainda não foi salva
(`evs:pendente:mapa:<id>`) e a recupera se a aba fechar antes do salvamento.

Métricas e conexões vêm sempre das tabelas próprias.

## Mapa mental

- `src/lib/mapa/modelo.js`: documento e operações (funções puras, base do desfazer).
- `src/lib/mapa/layout.js`: disposição automática (para os lados ou organograma),
  linhas curvas ou retas, navegação por setas e alvo de arrastar.
- `src/pages/Mapas/Quadro.jsx`: quadro (câmera, edição no lugar, teclado, arrastar).
- `src/pages/Mapas/barras.jsx`: ferramentas, barra do item selecionado, atalhos.

Feito no formato do mapa mental do Whimsical: Tab cria filho, Enter cria irmão,
arrastar muda de lugar, ícone, link, cor e traço da linha, recolher ramo, colar
lista como ramos. Além do mapa: nota adesiva e texto solto. Não tem as outras
ferramentas de quadro do Whimsical (formas de fluxograma, conectores livres,
desenho à mão, comentários, IA) nem exportar imagem.

## Pendências

1. **Aplicar a migration 0014 no Supabase.** Ela foi testada num Postgres local
   (PGlite) com 51 verificações, incluindo as travas do papel `cliente`. O
   caminho "conta → tabelas" de `rascunhos.js` ainda não rodou contra um banco
   de verdade: conferir de ponta a ponta ao aplicar, e depois remover os modos
   conta e local.
2. **Acesso do cliente.** O banco já prevê (papel `cliente`, tabela `convites`,
   `ver_convite`, `aceitar_convite`, cadastro por convite). Faltam a tela de gerar
   o link e a página de aceitar, e ligar o login obrigatório (`VITE_REQUIRE_AUTH=1`)
   antes de qualquer cliente entrar. As Edge Functions de escrita também precisam
   recusar o papel `cliente`.
3. **Instagram.** Só o lugar reservado em Conexões e em Empresas. Precisa da
   permissão de Instagram no app da Meta e de uma função de sincronização.

## Rodar

```bash
npm run dev -- --port 5601 --strictPort
```
