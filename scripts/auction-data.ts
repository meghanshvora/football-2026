import type { LeagueName, PlayerPosition } from '../lib/types';

export interface AuctionPlayerSpec {
  label: string;
  pitchSearchName: string;
  league: LeagueName;
  position: PlayerPosition;
  price?: number;
  clubHint?: string;
}

export interface AuctionTeamSpec {
  name: string;
  owners: string[];
  players: AuctionPlayerSpec[];
}

function pl(
  label: string,
  pitchSearchName: string,
  position: PlayerPosition,
  clubHint?: string
): AuctionPlayerSpec {
  return { label, pitchSearchName, league: 'Premier League', position, price: 0, clubHint };
}

function ll(
  label: string,
  pitchSearchName: string,
  position: PlayerPosition,
  clubHint?: string
): AuctionPlayerSpec {
  return { label, pitchSearchName, league: 'La Liga', position, price: 0, clubHint };
}

export const TEAM_1_MEGHANSH_ARIN: AuctionTeamSpec = {
  name: 'Meghansh/Arin',
  owners: ['Meghansh', 'Arin'],
  players: [
    ll('Álex Baena', 'Alex Baena', 'MID', 'Villarreal'),
    ll('Nico Williams', 'Nico Williams', 'FWD', 'Athletic Club'),
    pl('Anthony Gordon', 'Anthony Gordon', 'FWD', 'Newcastle'),
    pl('Brian Brobbey', 'Brian Brobbey', 'FWD'),
    pl('Omar Marmoush', 'Omar Marmoush', 'FWD', 'Manchester City'),
    ll('Antony', 'Antony', 'FWD', 'Real Betis'),
    ll('Vinícius Júnior', 'Vinicius Junior', 'FWD', 'Real Madrid'),
    ll('Iago Aspas', 'Iago Aspas', 'FWD', 'Celta Vigo'),
    pl('Yoane Wissa', 'Yoane Wissa', 'FWD'),
    pl('Martin Ødegaard', 'Martin Odegaard', 'MID', 'Arsenal'),
    pl('Noni Madueke', 'Noni Madueke', 'MID', 'Arsenal'),
    pl('Jérémy Doku', 'Jeremy Doku', 'MID', 'Manchester City'),
    pl('Bukayo Saka', 'Bukayo Saka', 'MID', 'Arsenal'),
    pl('Florian Wirtz', 'Florian Wirtz', 'MID', 'Liverpool'),
    ll('Jude Bellingham', 'Jude Bellingham', 'MID', 'Real Madrid'),
    pl('Rayan Cherki', 'Rayan Cherki', 'MID', 'Manchester City'),
    pl('Dominik Szoboszlai', 'Dominik Szoboszlai', 'MID', 'Liverpool'),
    pl('Bryan Mbeumo', 'Bryan Mbeumo', 'MID', 'Manchester United'),
    pl('Marc Guéhi', 'Marc Guehi', 'DEF', 'Crystal Palace'),
    pl('Trent Alexander-Arnold', 'Trent Alexander-Arnold', 'DEF', 'Liverpool'),
    ll('João Cancelo', 'Joao Cancelo', 'DEF', 'Al Hilal'),
    ll('Pau Cubarsí', 'Pau Cubarsi', 'DEF', 'Barcelona'),
    pl('Ben White', 'Ben White', 'DEF', 'Arsenal'),
    ll('Fran García', 'Fran Garcia', 'DEF', 'Real Madrid'),
    pl('Alisson Becker', 'Alisson', 'GK', 'Liverpool'),
    pl('Gianluigi Donnarumma', 'Gianluigi Donnarumma', 'GK', 'Manchester City'),
  ],
};

export const TEAM_2_PIPALIA_DEEV: AuctionTeamSpec = {
  name: 'Pipalia/Deev',
  owners: ['Pipalia', 'Deev'],
  players: [
    pl('Pedro Neto', 'Pedro Neto', 'MID', 'Chelsea'),
    pl('Gabriel Jesus', 'Gabriel Jesus', 'FWD', 'Arsenal'),
    pl('Ademola Lookman', 'Ademola Lookman', 'FWD', 'Atalanta'),
    ll('Borja Iglesias', 'Borja Iglesias', 'FWD'),
    ll('Ferran Jutglà', 'Ferran Jutgla', 'FWD', 'Celta Vigo'),
    pl('Nicolas Jackson', 'Nicolas Jackson', 'FWD', 'Chelsea'),
    pl('Richarlison', 'Richarlison', 'FWD', 'Tottenham'),
    pl('Yan Diomande', 'Yan Diomande', 'FWD'),
    ll('Kylian Mbappé', 'Kylian Mbappe', 'FWD', 'Real Madrid'),
    ll('Alexander Sørloth', 'Alexander Sorloth', 'FWD', 'Atletico Madrid'),
    pl('Phil Foden', 'Phil Foden', 'MID', 'Manchester City'),
    pl('Jack Grealish', 'Jack Grealish', 'MID', 'Manchester City'),
    ll('Dani Olmo', 'Dani Olmo', 'MID', 'Barcelona'),
    ll('Isco', 'Isco', 'MID', 'Real Betis'),
    pl('Rio Ngumoha', 'Rio Ngumoha', 'MID', 'Liverpool'),
    pl('Eberechi Eze', 'Eberechi Eze', 'MID', 'Arsenal'),
    pl('Bernardo Silva', 'Bernardo Silva', 'MID', 'Manchester City'),
    pl('Matheus Cunha', 'Matheus Cunha', 'MID', 'Manchester United'),
    pl('Nico O\'Reilly', 'Nico O\'Reilly', 'DEF', 'Manchester City'),
    ll('Xavi Espart', 'Xavi Espart', 'DEF'),
    pl('Jurriën Timber', 'Jurrien Timber', 'DEF', 'Arsenal'),
    pl('Pedro Porro', 'Pedro Porro', 'DEF', 'Tottenham'),
    pl('William Saliba', 'William Saliba', 'DEF', 'Arsenal'),
    ll('Eric García', 'Eric Garcia', 'DEF', 'Barcelona'),
    ll('Thibaut Courtois', 'Thibaut Courtois', 'GK', 'Real Madrid'),
    ll('Álvaro Valles', 'Alvaro Valles', 'GK', 'Real Betis'),
  ],
};

export const TEAM_3_JAI: AuctionTeamSpec = {
  name: 'Jai/Vyom',
  owners: ['Jai', 'Vyom'],
  players: [
    pl('Alejandro Garnacho', 'Alejandro Garnacho', 'MID', 'Manchester United'),
    pl('Nicolas Pépé', 'Nicolas Pepe', 'FWD'),
    ll('Pablo Fornals', 'Pablo Fornals', 'MID', 'Real Betis'),
    ll('Georges Mikautadze', 'Georges Mikautadze', 'FWD', 'Villarreal'),
    ll('Lamine Yamal', 'Lamine Yamal', 'FWD', 'Barcelona'),
    ll('Jorge de Frutos', 'Jorge de Frutos', 'FWD', 'Rayo Vallecano'),
    pl('Alexander Isak', 'Alexander Isak', 'FWD', 'Newcastle'),
    pl('Cole Palmer', 'Cole Palmer', 'MID', 'Chelsea'),
    ll('Víctor Muñoz', 'Victor Munoz', 'MID', 'Osasuna'),
    pl('Declan Rice', 'Declan Rice', 'MID', 'Arsenal'),
    pl('Morgan Rogers', 'Morgan Rogers', 'MID', 'Aston Villa'),
    pl('Elliot Anderson', 'Elliot Anderson', 'MID', 'Nottingham Forest'),
    pl('Bruno Guimarães', 'Bruno Guimaraes', 'MID', 'Newcastle'),
    pl('Antoine Semenyo', 'Antoine Semenyo', 'MID', 'Bournemouth'),
    ll('Arda Güler', 'Arda Guler', 'MID', 'Real Madrid'),
    pl('Morgan Gibbs-White', 'Morgan Gibbs-White', 'FWD', 'Nottingham Forest'),
    ll('Jérémy Jacquet', 'Jeremy Jacquet', 'DEF'),
    pl('Joško Gvardiol', 'Josko Gvardiol', 'DEF', 'Manchester City'),
    pl('Marco Palestra', 'Marco Palestra', 'DEF', 'Chelsea'),
    pl('Riccardo Calafiori', 'Riccardo Calafiori', 'DEF', 'Arsenal'),
    ll('Alejandro Balde', 'Alejandro Balde', 'DEF', 'Barcelona'),
    pl('Levi Colwill', 'Levi Colwill', 'DEF', 'Chelsea'),
    pl('Reece James', 'Reece James', 'DEF', 'Chelsea'),
    pl('Marc Cucurella', 'Marc Cucurella', 'DEF', 'Chelsea'),
    pl('David Raya', 'David Raya', 'GK', 'Arsenal'),
    pl('Andrei Radu', 'Andrei Radu', 'GK'),
  ],
};

export const TEAM_4_SMIT_VARUN: AuctionTeamSpec = {
  name: 'Smit/Varun',
  owners: ['Smit', 'Varun'],
  players: [
    ll('Hamza Abdelkarim', 'Hamza Abdelkarim', 'FWD', 'Barcelona'),
    ll('Mikel Oyarzabal', 'Mikel Oyarzabal', 'FWD', 'Real Sociedad'),
    ll('Carlos Espí', 'Carlos Espi', 'FWD', 'Real Betis'),
    ll('Alberto Moleiro', 'Alberto Moleiro', 'MID', 'Villarreal'),
    pl('Christos Tzolis', 'Christos Tzolis', 'MID'),
    ll('Martín Zubimendi', 'Martin Zubimendi', 'MID', 'Real Madrid'),
    pl('Kai Havertz', 'Kai Havertz', 'FWD', 'Arsenal'),
    pl('Enzo Fernández', 'Enzo Fernandez', 'MID', 'Chelsea'),
    pl('Moisés Caicedo', 'Moisés Caicedo', 'MID', 'Chelsea'),
    pl('Danny Welbeck', 'Danny Welbeck', 'FWD', 'Brighton'),
    pl('João Pedro', 'Joao Pedro', 'FWD', 'Chelsea'),
    pl('Bruno Fernandes', 'Bruno Fernandes', 'MID', 'Manchester United'),
    pl('Benjamin Šeško', 'Benjamin Sesko', 'FWD', 'Manchester United'),
    pl('Kobbie Mainoo', 'Kobbie Mainoo', 'MID', 'Manchester United'),
    pl('Erling Haaland', 'Erling Haaland', 'FWD', 'Manchester City'),
    ll('Gerard Martín', 'Gerard Martin', 'DEF', 'Barcelona'),
    ll('Piero Hincapié', 'Piero Hincapie', 'DEF', 'Bayer Leverkusen'),
    pl('Denzel Dumfries', 'Denzel Dumfries', 'DEF'),
    pl('Lewis Hall', 'Lewis Hall', 'DEF', 'Newcastle'),
    pl('Harry Maguire', 'Harry Maguire', 'DEF', 'Manchester United'),
    pl('Matheus Nunes', 'Matheus Nunes', 'DEF', 'Manchester City'),
    pl('Gabriel Magalhães', 'Gabriel Magalhaes', 'DEF', 'Arsenal'),
    pl('Emiliano Martínez', 'Emiliano Martinez', 'GK', 'Aston Villa'),
    ll('Joan García', 'Joan Garcia', 'GK', 'Barcelona'),
    pl('Marcus Rashford', 'Marcus Rashford', 'MID', 'Manchester United'),
    pl('Karim Adeyemi', 'Karim Adeyemi', 'FWD', 'Borussia Dortmund'),
  ],
};

export const TEAM_5_MEHTA_LODHA: AuctionTeamSpec = {
  name: 'Mehta/Lodha',
  owners: ['Mehta', 'Lodha'],
  players: [
    ll('Julián Álvarez', 'Julian Alvarez', 'FWD', 'Atletico Madrid'),
    pl('Evanilson', 'Evanilson', 'FWD', 'Bournemouth'),
    pl('Viktor Gyökeres', 'Viktor Gyokeres', 'FWD', 'Arsenal'),
    pl('Dominic Solanke', 'Dominic Solanke', 'FWD', 'Tottenham'),
    pl('Nick Woltemade', 'Nick Woltemade', 'FWD', 'Newcastle'),
    ll('Raphinha', 'Raphinha', 'FWD', 'Barcelona'),
    ll('Abde Ezzalzouli', 'Abde Ezzalzouli', 'FWD', 'Real Betis'),
    ll('Álvaro García', 'Alvaro Garcia', 'MID', 'Rayo Vallecano'),
    ll('Frenkie de Jong', 'Frenkie de Jong', 'MID', 'Barcelona'),
    pl('Cody Gakpo', 'Cody Gakpo', 'MID', 'Liverpool'),
    pl('Joe Willock', 'Joe Willock', 'MID', 'Newcastle'),
    ll('Pedri', 'Pedri', 'MID', 'Barcelona'),
    ll('Marc Bernal', 'Marc Bernal', 'MID', 'Barcelona'),
    ll('Federico Valverde', 'Federico Valverde', 'MID', 'Real Madrid'),
    pl('Rodri', 'Rodri', 'MID', 'Manchester City'),
    ll('Fermín López', 'Fermin Lopez', 'MID', 'Barcelona'),
    pl('Marcos Senesi', 'Marcos Senesi', 'DEF', 'Bournemouth'),
    pl('Estêvão', 'Estevao', 'MID', 'Chelsea'),
    ll('Alejandro Grimaldo', 'Alejandro Grimaldo', 'DEF', 'Atletico Madrid'),
    pl('Virgil van Dijk', 'Virgil van Dijk', 'DEF', 'Liverpool'),
    ll('Robin Le Normand', 'Robin Le Normand', 'DEF', 'Atletico Madrid'),
    ll('Jules Koundé', 'Jules Kounde', 'DEF', 'Barcelona'),
    pl('Jeremie Frimpong', 'Jeremie Frimpong', 'DEF', 'Liverpool'),
    ll('Juan Foyth', 'Juan Foyth', 'DEF', 'Villarreal'),
    ll('Unai Simón', 'Unai Simon', 'GK', 'Athletic Club'),
    ll('Jan Oblak', 'Jan Oblak', 'GK', 'Atletico Madrid'),
  ],
};

export const AUCTION_TEAMS = [
  TEAM_1_MEGHANSH_ARIN,
  TEAM_2_PIPALIA_DEEV,
  TEAM_3_JAI,
  TEAM_4_SMIT_VARUN,
  TEAM_5_MEHTA_LODHA,
];

/**
 * Positions as recorded in the auction Excel, which is the source of truth.
 * Several were seeded from the players' usual real-world roles instead, which
 * changes goal value, clean-sheet value and the goals-conceded penalty.
 */
export const POSITION_CORRECTIONS: Record<string, PlayerPosition> = {
  'Bukayo Saka': 'MID',
  'Jérémy Doku': 'MID',
  'Noni Madueke': 'MID',
  'Bryan Mbeumo': 'MID',
  'Pedro Neto': 'MID',
  'Alejandro Garnacho': 'MID',
  'Marcus Rashford': 'MID',
  'Alberto Moleiro': 'MID',
  'Christos Tzolis': 'MID',
  'Morgan Gibbs-White': 'FWD',
  'William Saliba': 'DEF',
  'Matheus Nunes': 'DEF',
};
