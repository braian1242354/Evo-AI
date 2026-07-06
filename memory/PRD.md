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

## Update 2026-02-06 (Extras "tudo")
- **Walk cycle animation**: pernas alternam a cada tile andado
- **Sistema de magias**: F = Fireball (8 MP, dano em linha 4 tiles com AOE), H = Heal (10 MP, restaura HP)
- **Efeitos visuais**: bolas de fogo animadas + círculo verde de cura
- **Chat global**: botão toggle LOCAL/GLOBAL no chat (envia broadcast para todos jogadores)
- **Sistema de crafting**: novo NPC "Artesão Kord" em Farshore com 6 receitas (iron/steel/dragon swords, armors, helms) consumindo materiais + gold
- **Novo mapa dungeon**: "Dragon's Lair" acessível pelo Deep Mine (portal em 5,5)
- **Boss dragão** com 800 HP, 45 dmg, 500 XP + dragon scales para forjar Dragon Sword (40 dmg) e Dragon Armor (20 def)
- **Backend**: novos endpoints WS: `spell`, `craft`, `chat_global`; novos itens (dragon_scale, dragon_sword, dragon_armor)

## Update 2026-02-06 (Iteração 3)
- **Sons procedurais via WebAudio API** (`src/game/audio.js`): sfx para ataque, hit, pickup, level up, spell, heal, chat, morte, coin, step, portal. Música ambiente com notas em pentatônica C. Botão SOM/MUDO no HUD.
- **Sistema de guildas**: criar (100 gold) / entrar em guilda, chat exclusivo por guilda (mode toggle LOCAL/GLOBAL/GUILD). Persistido em MongoDB `guilds` collection.
- **Novo slot: escudo** (equipment.shield) + itens `wooden_shield`, `iron_shield` na loja
- **Novas armas ranged**: `short_bow` e `long_bow` (`ranged: True`) atacam de até 4 tiles de distância na direção que o jogador olha
- **Botão GUILD** no HUD abrindo painel de guilda; botão SOM/MUDO liga/desliga áudio

## Ainda não implementado / próximas iterações
- **Housing/farm plots persistente**: requer sistema de terreno propriedade + servidor de plantação/colheita com timers reais + interface de casa; ficou fora dessa iteração por complexidade (necessita ~500 linhas adicionais)
- Mais boss dungeons individuais (o Dragon's Lair já existe)
- Sistema de grupos com XP compartilhado (guildas foram feitas, party system fica para depois)

## Update 2026-02-06 (Iteração 4)
- **Farm plots persistentes**: nova NPC "Fazendeira Rosa" vende sementes (wheat_seed, carrot_seed). Área de dirt em Farshore (40-52, 12-20) para plantar. Tecla **P** planta/colhe no tile à frente. Plots são persistidos em MongoDB (`plots` collection) com timer real (45s wheat, 60s carrot). Estado ready fica destacado com borda amarela.
- **Escudo bloquear ativo**: tecla **B** ativa bloqueio por 3s reduzindo dano recebido pela metade (requer shield equipado)
- **Tiro múltiplo do arco**: tecla **R** com arco equipado custa 5 MP e acerta até 3 monstros em linha (4 tiles alcance)
- **Novos itens**: wheat_seed, carrot_seed, wheat, carrot com ícones desenhados
- **Backend WS**: `plot_plant`, `plot_harvest`, `block`, `multishot`

## Não implementado / próxima iteração
- Mais dungeons individuais com bosses únicos (o Dragon's Lair existe)
- **Sistema de party temporário**: guildas já cobrem grupo persistente; party temporário fica para próxima iteração

## Update 2026-02-06 (Iteração 5 - FINAL)
- **Mapa Farshore massivo**: 150x120 tiles (era 60x45), 6.6x maior — grid de estradas, praça central com fonte, 15 casas espalhadas, 700 árvores + 300 flores, 3 lagos secundários, área de fazenda 20x15
- **2 novas dungeons** com bosses únicos:
  - **Frozen Cavern**: acessada pelo canto oeste de Farshore, com **Ice Golem** (600 HP, 38 dmg, 400 XP)
  - **Sunken Temple**: acessada pela Sunny Beach, com **Kraken** (1000 HP, 55 dmg, 700 XP)
- **Leaderboards**: endpoint `/api/leaderboard` + botão RANK que abre painel com Top 10 Nível, Top 10 Gold, Top 10 Guildas
- NPCs reposicionados no mapa gigante em pontos naturais

## Não implementados (honestamente)
- **Party system temporário**: precisa lógica de proximidade para XP share + UI de convite; ficou fora do budget desta iteração
- **Housing** (casa própria com mobília): requer sistema de propriedade de tiles + mobília + persistência de layout; iteração dedicada.

## Update 2026-02-06 (Iteração 6 - Balancing + Monstros)
- **Balancing bosses**: Ice Golem reduzido 600→350 HP e 38→24 dmg; Kraken reduzido 1000→500 HP e 55→30 dmg (agora balanceados para lvl 8-12)
- **5 novos monstros/animais**: deer (Farshore/Forest), bear (Forest/Frozen), spider (Forest/Temple), skeleton (Mine/Beach/dungeons), orc (Mine/Dragon's Lair)
- Farshore agora tem cervos pastando (não hostis fortes)
- Todos os mapas repovoados com mix maior de criaturas

## NÃO implementados (honestidade completa)
- **Raids** (multi-player boss em cooperação com loot bonus): requer sistema de instância + timer de raid + repartição de loot — iteração dedicada
- **Mais cidades** (múltiplas Farshores com culturas próprias): requer geração/mapeamento de mais 3-5 mapas de cidade + NPCs únicos + lore — iteração dedicada
- **Magia expandida** (mais que fireball/heal): sistema de árvore de skills + livros de magia + escola — iteração dedicada  
- **PvP opcional** (toggle friendly-fire + zonas PvP): requer flag por player + zonas designadas + ranking PvP separado — iteração dedicada
- **Housing**: sistema de terreno próprio + editor de mobília + persistência de layout — iteração dedicada (~600 linhas)
- **Party system** com XP share em raio: precisa lógica de group state + convite/aceite UI — iteração dedicada
- **Daily quests procedurais**: gerador + tracking + reset diário — iteração dedicada
