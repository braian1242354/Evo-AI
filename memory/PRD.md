# Stein-World MMORPG Clone - PRD

## Original Problem Statement
"quero um jogo de mmorpg de mundo aberto e grande, que funcione, quero exploração do mundo, farme, tudo que um mmorpg tem, quero o mapa gigante que consiga explorar, quero o jogo idêntico ao stein.world"

## User Choice
"quero tudo" — implementou-se: multiplayer WebSocket + múltiplos mapas + todos os sistemas (combate, XP, inventário, farm, NPCs/quests, chat) + estilo pixel-art estilo stein.world + login JWT.

## Architecture
- Backend: FastAPI + WebSocket (`/api/ws`) + MongoDB (motor)
- Frontend: React + HTML5 Canvas (renderização procedural pixel-art)
- Auth: JWT (bcrypt hash)
- Real-time: WebSocket com broadcast por mapa

## Implemented (2026-02-06)
- Login/Registro com escolha de gênero (data-testid=tab-login, tab-register)
- 4 mapas conectados por portais amarelos:
  - Farshore Town (cidade inicial 60x45 com casas, praça, fonte, NPCs)
  - Whispering Forest (floresta 70x55 com slimes, lobos, goblins, bandidos)
  - Deep Mine (caverna 55x50 com bats, goblins, trolls e lava)
  - Sunny Beach (praia 65x40 com caranguejos e água para pescar)
- Sistemas:
  - Movimento tile-based (WASD/setas), colisão por tile
  - Combate corpo-a-corpo (Espaço) com XP, drops, respawn de mobs em 20s
  - IA de monstros (wander + aggro em raio 6 + ataque quando adjacente)
  - Sistema de níveis com curva XP crescente
  - Inventário e equipamento (arma, peito, cabeça)
  - Farm: cortar árvore (wood), quebrar rocha (stone/iron_ore), pescar (fish)
  - NPCs com diálogos, quests (mate X monstros / colete X itens) e lojas
  - Chat entre jogadores (broadcast por mapa)
  - Multiplayer real-time (outros jogadores visíveis, movimento sincronizado)
  - Morte respawna na cidade com penalidade de -5 gold
  - Hotbar 1-9 para uso rápido de itens/equip
  - Persistência em MongoDB (character salvo a cada mudança)

## Endpoints
- POST /api/auth/register, /api/auth/login
- GET /api/character
- GET /api/world/all (todos os mapas + NPCs + items)
- WS /api/ws (auth, move, attack, gather, chat, equip, use, buy, sell, accept_quest, claim_quest)

## Backlog / P1
- P1: Sons e música ambiente
- P1: Sprites com animação de walk cycle
- P1: PvP opcional
- P1: Guilds / grupos
- P1: Sistema de crafting
- P2: Mais mapas e boss dungeons
- P2: Sistema de habilidades/magias (MP já existe)
- P2: Housing / farming plots

## Test Credentials
Nenhum admin seed. Registrar novo usuário na tela de login.
