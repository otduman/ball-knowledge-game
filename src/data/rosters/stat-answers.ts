import { parseRoster } from '../parse';

/**
 * Everyone who answers a daily stat question and was not on the roster already:
 * mostly winners from before the television era. Kept apart from the main lists
 * because `scripts/build-stats.ts` decides who belongs here. When it reports a
 * missing name, add the row here and the article to scripts/people.json.
 */
export const FOOTBALL_ANSWERS = parseRoster(
  'football',
  `
Ademir|Brazil|4|Ademir de Menezes
Allan Simonsen|Denmark|4
Anderson|Brazil|4|Anderson Oliveira
Andrzej Szarmach|Poland|4
Angelo Schiavio|Italy|4
Anthony Martial|France|4
Bert Patenaude|United States|4
Burhan Sargin|Turkiye|4|Burhan Sargın
Carlos Borges|Uruguay|4
Christian Panucci|Italy|4
Daniel Sturridge|England|4
Darren Bent|England|4
Dion Dublin|England|4
Drazan Jerkovic|Croatia|4|Dražan Jerković
Dusan Bajevic|Bosnia and Herzegovina|4|Dušan Bajević
Désiré Doué|France|4
Edmund Conen|Germany|4
Elliot Anderson|England|4
Emilio Butragueño|Spain|4|El Buitre
Erich Probst|Austria|4
Ernst Wilimowski|Poland|4|Ernest Wilimowski
Flórián Albert|Hungary|4
Geoff Hurst|England|4
Gianni Rivera|Italy|4
Grzegorz Lato|Poland|4
Guillermo Stábile|Argentina|4
Gustav Wetterström|Sweden|4
Harry Andersson|Sweden|4
Igor Belanov|Ukraine|4
Jimmy Floyd Hasselbaink|Netherlands|4
Josef Hügi|Switzerland|4|Seppe Hügi
Josef Masopust|Czech Republic|4
José Bosingwa|Portugal|4
Leonel Sánchez|Chile|4
Les Ferdinand|England|4
Leônidas|Brazil|4|Leônidas da Silva
Luis Suárez Miramontes|Spain|4|Luisito Suárez
László Kiss|Hungary|4
Max Morlock|Germany|4
Morgan Rogers|England|4
Míchel|Spain|4|José Miguel González
Oldřich Nejedlý|Czech Republic|4
Oleg Salenko|Russia|4
Omar Sívori|Argentina|4|Enrique Omar Sívori
Owen Hargreaves|England|4
Pau Cubarsí|Spain|4
Pauleta|Portugal|4|Pedro Pauleta
Paulo Ferreira|Portugal|4
Paulo Sousa|Portugal|4
Pedro Cea|Uruguay|4
Preben Elkjær|Denmark|4|Preben Elkjaer
Renato Sanches|Portugal|4
Rob Rensenbrink|Netherlands|4
Robbie Fowler|England|4
Scott Carson|England|4
Sándor Kocsis|Hungary|4
Theodor Wagner|Austria|4|Turl Wagner
Tomáš Skuhravý|Czech Republic|4
Valentin Ivanov|Russia|4
Vavá|Brazil|4
Yan Diomande|Ivory Coast|4
Zbigniew Boniek|Poland|4
Óscar Míguez|Uruguay|4
`,
);

export const NBA_ANSWERS = parseRoster(
  'nba',
  `
AJ Dybantsa|United States|3
Alvan Adams|United States|3
Andy Tonkovich|United States|3
Art Heyman|United States|3
Austin Carr|United States|3
B.J. Armstrong|United States|3
Bill Cartwright|United States|3
Bill McGill|United States|3|The Hill
Bob Boozer|United States|3
Bob Harrison|United States|3
Bob Lanier|United States|3
Brian Shaw|United States|3
Buck Williams|United States|3
Cazzie Russell|United States|3
Chuck Person|United States|3
Chuck Share|United States|3|Charlie Share
Clifton McNeely|United States|3
Clyde Lovellette|United States|3
Damon Stoudamire|United States|3
Darrell Griffith|United States|3
Devean George|United States|3
Dick Ricketts|United States|3
Dickey Simpkins|United States|3
Don Meineke|United States|3|Monk Meineke
Don Nelson|United States|3|Don Nelson Sr
Doug Collins|United States|3
Ernie DiGregorio|United States|3|Ernie D
Frank Ramsey|United States|3
Frank Saul|United States|3|Pep Saul
Frank Selvy|United States|3
Fred Hetzel|United States|3
Gene Conley|United States|3
Gene Guarilia|United States|3
Gene Melchiorre|United States|3
Geoff Petrie|United States|3
George Yardley|United States|3
Gerald Henderson Sr|United States|3|Gerald Henderson
Hot Rod Hundley|United States|3|Rod Hundley
Howie Shannon|United States|3
Jamaal Wilkes|United States|3|Silk Wilkes; Keith Wilkes
James Edwards|United States|3
James Jones|United States|3
Jim Barnes|United States|3|Bad News Barnes
Jim Loscutoff|United States|3
Jim Pollard|United States|3
Jimmy Walker|United States|3
Joe Barry Carroll|United States|3
Joe Fulks|United States|3
John Lucas II|United States|3|John Lucas
John Paxson|United States|3
John Salley|United States|3
Jud Buechler|United States|3
Kent Benson|United States|3
Kevon Looney|United States|3
Kurt Rambis|United States|3
LaRue Martin|United States|3
Larry Siegfried|United States|3
Mario Elie|United States|3
Mark Jackson|United States|3
Mark Workman|United States|3
Maurice Stokes|United States|3
Max Zaslofsky|United States|3
Michael Carter-Williams|United States|3|MCW
Michael Cooper|United States|3
Mitch Kupchak|United States|3
Neil Johnston|United States|3
Patrick McCaw|United States|3
Paul Arizin|United States|3
Paul Silas|United States|3
Pervis Ellison|United States|3
Phil Ford|United States|3
Randy Brown|United States|3
Ray Felix|United States|3
Satch Sanders|United States|3|Tom Sanders
Scott Williams|United States|3
Si Green|United States|3|Sihugo Green
Sidney Wicks|United States|3
Slater Martin|United States|3
Stacey King|United States|3
Terry Dischinger|United States|3
Vern Mikkelsen|United States|3
Walter Davis|United States|3
Whitey Skoog|United States|3|Myer Skoog
Will Perdue|United States|3
Willie Naulls|United States|3
Woody Sauldsberry|United States|3
`,
);
