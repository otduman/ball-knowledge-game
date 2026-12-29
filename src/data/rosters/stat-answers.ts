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
Agne Simonsson|Sweden|4
Alan Ball Jr.|England|4
Alassane Pléa|France|4
Alcides Ghiggia|Uruguay|4
Alessandro Altobelli|Italy|4
Alexandre Lacazette|France|4
Allan Saint-Maximin|France|4
Allan Simonsen|Denmark|4
Amarildo|Brazil|4
Anastasios Douvikas|Greece|4
Anderson|Brazil|4|Anderson Oliveira
Andoni Zubizarreta|Spain|4
Andrey Tikhonov|Russia|4
Andros Townsend|England|4
Andrzej Szarmach|Poland|4
André-Pierre Gignac|France|4
Andy Carroll|England|4
Andy Gray|Scotland|4
Angelo Schiavio|Italy|4
Angelo Sormani|Brazil|4
Anthony Knockaert|France|4
Anthony Martial|France|4
Antonio Carbajal|Mexico|4
Antonín Puč|Czech Republic|4
Bafétimbi Gomis|France|4
Bernd Hobsch|Germany|4
Bert Patenaude|United States|4
Burhan Sargin|Turkiye|4|Burhan Sargın
Carlos Baleba|Cameroon|4
Carlos Borges|Uruguay|4
Carlos Castilho|Brazil|4
Carlos Peucelle|Argentina|4
Charlie Daniels|England|4
Chris Sutton|England|4
Christian Panucci|Italy|4
Christopher Nkunku|France|4
Claudio López|Argentina|4
Claudio Reyna|United States|4
Clive Allen|England|4
Colin Todd|England|4
Cristhian Stuani|Uruguay|4
Cyrille Regis|England|4
Dado Pršo|Croatia|4
Daniel Bertoni|Argentina|4
Daniel Sturridge|England|4
Danny Ings|England|4
Darko Pančev|North Macedonia|4
Darren Bent|England|4
David Brooks|Wales|4
David Ginola|France|4
David James|England|4
David Platt|England|4
David Raya|Spain|4
Demarai Gray|Jamaica|4
Denis Caniza|Paraguay|4
Denílson|Brazil|4
Dick Nanninga|Netherlands|4
Dida|Brazil|4|Nélson Dida
Diego Gómez|Paraguay|4
Dimitri Payet|France|4
Dion Dublin|England|4
Djalma Santos|Brazil|4
Dobromir Zhechev|Bulgaria|4
Dominic Solanke|England|4
Dorin Mateuț|Romania|4
Drazan Jerkovic|Croatia|4|Dražan Jerković
Dudu Georgescu|Romania|4
Dusan Bajevic|Bosnia and Herzegovina|4|Dušan Bajević
Désiré Doué|France|4
Edmund Conen|Germany|4
Ehsan Hajsafi|Iran|4
Eiji Kawashima|Japan|4
Elliot Anderson|England|4
Emiliano Buendía|Argentina|4
Emilio Butragueño|Spain|4|El Buitre
Emmanuel Petit|France|4
Enrico Albertosi|Italy|4
Enzo Scifo|Belgium|4
Erich Probst|Austria|4
Erik Lamela|Argentina|4
Ermedin Demirović|Bosnia and Herzegovina|4
Ernst Wilimowski|Poland|4|Ernest Wilimowski
Erwin Vandenbergh|Belgium|4
Evanilson|Brazil|4
Fabian Schär|Switzerland|4
Fermín López|Spain|4
Fernando Gomes|Portugal|4
Fernando Hierro|Spain|4
Fernando Morientes|Spain|4
Fernando Muslera|Uruguay|4
Flórián Albert|Hungary|4
Franck Sauzée|France|4
Franky Van der Elst|Belgium|4
Friaça|Brazil|4
Frode Johnsen|Norway|4
Fábio|Brazil|4
Gary Pallister|England|4
Gary Shaw|England|4
Geoff Hurst|England|4
Georgi Slavkov|Bulgaria|4
Gerard López|Spain|4
Giacinto Facchetti|Italy|4
Giampiero Boniperti|Italy|4
Gianluca Zambrotta|Italy|4
Gianluigi Lentini|Italy|4
Gianni Rivera|Italy|4
Gino Colaussi|Italy|4
Giuseppe Bergomi|Italy|4
Giuseppe Savoldi|Italy|4
Glenn Ferguson|Northern Ireland|4
Glenn Hoddle|England|4
Graeme Armstrong|Scotland|4
Grafite|Brazil|4
Graham Alexander|Scotland|4
Grzegorz Lato|Poland|4
Guillermo Stábile|Argentina|4
Gustav Wetterström|Sweden|4
György Sárosi|Hungary|4
Gérson|Brazil|4
Hans Krankl|Austria|4
Harald Nielsen|Denmark|4
Harrison Reed|England|4
Harry Andersson|Sweden|4
Harry Wilson|Wales|4
Harvey Barnes|England|4
Helmut Haller|Germany|4
Helmut Rahn|Germany|4
Hong Myung-bo|South Korea|4
Hwang Sun-hong|South Korea|4
Héctor Castro|Uruguay|4
Héctor Moreno|Mexico|4
Héctor Yazalde|Argentina|4
Ian Callaghan|England|4
Igor Belanov|Ukraine|4
Irfan Can Kahveci|Turkiye|4|İrfan Can Kahveci
Ivan Klasnić|Croatia|4
Ivica Olić|Croatia|4
Jacques Songo'o|Cameroon|4
James Maddison|England|4
Jan Ceulemans|Belgium|4
Javier Saviola|Argentina|4
Jean Michaël Seri|Ivory Coast|4
Jean-Marie Pfaff|Belgium|4
Jens Cajuste|Sweden|4
Jermaine Jenas|England|4
Jesse Lingard|England|4
Jim Leighton|Scotland|4
Jimmy Floyd Hasselbaink|Netherlands|4
Johan Neeskens|Netherlands|4
John Wark|Scotland|4
Jonny Otto|Spain|4
Jorge Burruchaga|Argentina|4
Jorge Valdano|Argentina|4
Jorginho|Italy|4|Jorge Luiz Frello
Joseba Llorente|Spain|4
Josef Hügi|Switzerland|4|Seppe Hügi
Josef Masopust|Czech Republic|4
Josip Skoblar|Croatia|4
José Bosingwa|Portugal|4
José Luis Brown|Argentina|4
João Moutinho|Portugal|4
João Mário|Portugal|4
Juninho Paulista|Brazil|4
Juul Ellerman|Netherlands|4
Jádson|Brazil|4
Karim Adeyemi|Germany|4
Karl-Heinz Schnellinger|Germany|4
Kees Kist|Netherlands|4
Kevin Beattie|England|4
Kevin Phillips|England|4
Kim Seung-gyu|South Korea|4
Kostas Mitroglou|Greece|4
Layvin Kurzawa|France|4
Lee Sharpe|England|4
Lee Woon-jae|South Korea|4
Leonel Sánchez|Chile|4
Les Ferdinand|England|4
Levan Kobiashvili|Georgia|4
Lewis Dunk|England|4
Leônidas|Brazil|4|Leônidas da Silva
Luc Nilis|Belgium|4
Luca Toni|Italy|4
Lucas Moura|Brazil|4
Lucas Pérez|Spain|4
Luis Suárez Miramontes|Spain|4|Luisito Suárez
Luiz Adriano|Brazil|4
László Kiss|Hungary|4
Léo Júnior|Brazil|4|Júnior; Junior
Maicon|Brazil|4|Maicon Sisenando
Manuel Lanzini|Argentina|4
Marc Wilmots|Belgium|4
Marco Simone|Italy|4
Marco Tardelli|Italy|4
Marius Trésor|France|4
Mark Milligan|Australia|4
Martin Peters|England|4
Martín Cáceres|Uruguay|4
Martín Zubimendi|Spain|4
Matheus Nunes|Portugal|4
Mathew Leckie|Australia|4
Matty Longstaff|England|4
Matz Sels|Belgium|4
Matěj Vydra|Czech Republic|4
Max Morlock|Germany|4
Mervyn Day|England|4
Mike Newell|England|4
Mislav Oršić|Croatia|4
Mohamed Al-Deayea|Saudi Arabia|4
Morgan Rogers|England|4
Moussa Djenepo|Mali|4
Mário Jardel|Brazil|4
Mário Zagallo|Brazil|4|Zagallo
Míchel|Spain|4|José Miguel González
Nenê|Brazil|4
Nico O'Reilly|England|4
Nicolò Tresoldi|Germany|4
Nikos Machlas|Greece|4
Nils Liedholm|Sweden|4
Noel Bailie|Northern Ireland|4
Norman Hunter|England|4
Nílton Santos|Brazil|4
Ola Aina|Nigeria|4
Oldřich Nejedlý|Czech Republic|4
Oleg Salenko|Russia|4
Omar Sívori|Argentina|4|Enrique Omar Sívori
Oscar Bobb|Norway|4
Owen Hargreaves|England|4
Pablo Dorado|Uruguay|4
Paco Gento|Spain|4|Francisco Gento
Pau Cubarsí|Spain|4
Paul Breitner|Germany|4
Paul Merson|England|4
Paul Walsh|England|4
Pauleta|Portugal|4|Pedro Pauleta
Paulo Ferreira|Portugal|4
Paulo Roberto Falcão|Brazil|4
Paulo Sousa|Portugal|4
Paulo da Silva|Paraguay|4
Pedro Cea|Uruguay|4
Pedro Rocha|Uruguay|4|Pedro Virgilio Rocha
Petar Zhekov|Bulgaria|4
Peter Barnes|England|4
Peter Reid|England|4
Pietro Anastasi|Italy|4
Preben Elkjær|Denmark|4|Preben Elkjaer
Predrag Dordević|Serbia|4|Predrag Đorđević
Pál Titkos|Hungary|4
Raimundo Orsi|Italy|4
Ray Clemence|England|4
Renato Sanches|Portugal|4
René van de Kerkhof|Netherlands|4
Ricardo Rodriguez|Switzerland|4|Ricardo Rodríguez
Rinat Dasayev|Russia|4
Rob Rensenbrink|Netherlands|4
Robbie Fowler|England|4
Robbie James|Wales|4
Roberto Boninsegna|Italy|4
Roberto Soldado|Spain|4
Rogério Ceni|Brazil|4
Roy Makaay|Netherlands|4
Rui Pedro|Portugal|4
Saman Ghoddos|Iran|4
Sami Al-Jaber|Saudi Arabia|4
Santos Iriarte|Uruguay|4
Scott Carson|England|4
Scott Parker|England|4
Seigo Narazaki|Japan|4
Sepp Maier|Germany|4
Sergei Semak|Russia|4
Sigurd Rushfeldt|Norway|4
Silvio Piola|Italy|4
Simone Inzaghi|Italy|4
Sotiris Kaiafas|Cyprus|4
Steve Moran|England|4
Stuart McCall|Scotland|4
Sylvain Wiltord|France|4
Sándor Kocsis|Hungary|4
Tanju Çolak|Turkiye|4
Terry McDermott|England|4
Theodor Wagner|Austria|4|Turl Wagner
Timmy Simons|Belgium|4
Tommy Hutchison|Scotland|4
Tomáš Skuhravý|Czech Republic|4
Toni Polster|Austria|4
Tony Cottee|England|4
Tony Ford|England|4
Tony Woodcock|England|4
Tuncay Şanli|Turkiye|4|Tuncay Şanlı
Uwe Rösler|Germany|4
Uwe Seeler|Germany|4
Valentin Ivanov|Russia|4
Valon Behrami|Switzerland|4
Vangelis Pavlidis|Greece|4
Vavá|Brazil|4
Victor Wanyama|Kenya|4
Vincenzo Iaquinta|Italy|4
Walter Pandiani|Uruguay|4
William Osula|Denmark|4
Willy van de Kerkhof|Netherlands|4
Wim Kieft|Netherlands|4
Wissam Ben Yedder|France|4
Wladyslaw Żmuda|Poland|4|Władysław Żmuda
Wolfgang Weber|Germany|4
Yacine Brahimi|Algeria|4
Yakubu|Nigeria|4
Yan Diomande|Ivory Coast|4
Yasuhito Endō|Japan|4
Yoshikatsu Kawaguchi|Japan|4
Yossi Benayoun|Israel|4
Zbigniew Boniek|Poland|4
Zito|Brazil|4
Zoltán Czibor|Hungary|4
Álvaro Negredo|Spain|4
Émerson Leão|Brazil|4
Óscar Míguez|Uruguay|4
`,
);

export const NBA_ANSWERS = parseRoster(
  'nba',
  `
AJ Dybantsa|United States|3
Aaron Brooks|United States|3
Adrian Smith|United States|3
Al Harrington|United States|3
Alan Henderson|United States|3
Allan Houston|United States|3
Alvan Adams|United States|3
Alvin Robertson|United States|3
Amir Johnson|United States|3
Andray Blatche|Philippines|3
Andre Miller|United States|3
Andy Tonkovich|United States|3
Anfernee Simons|United States|3
Art Heyman|United States|3
Austin Carr|United States|3
B.J. Armstrong|United States|3
Bill Cartwright|United States|3
Bill McGill|United States|3|The Hill
Bill Willoughby|United States|3
Billy Cunningham|United States|3
Bob Boozer|United States|3
Bob Harrison|United States|3
Bob Lanier|United States|3
Bobby Simmons|United States|3
Brent Barry|United States|3
Brian Shaw|United States|3
Buck Williams|United States|3
C. J. Miles|United States|3
Cazzie Russell|United States|3
Cedric Ceballos|United States|3
Charles Jones|United States|3
Charles Oakley|United States|3
Chuck Person|United States|3
Chuck Share|United States|3|Charlie Share
Clifford Robinson|United States|3
Clifton McNeely|United States|3
Clyde Lovellette|United States|3
Craig Hodges|United States|3
Daequan Cook|United States|3
Dale Ellis|United States|3
Damon Stoudamire|United States|3
Dana Barros|United States|3
Danny Schayes|United States|3
Darius Miles|United States|3
Darnell Hillman|United States|3
Darrell Armstrong|United States|3
Darrell Griffith|United States|3
Darryl Dawkins|United States|3
DeShawn Stevenson|United States|3
Dee Brown|United States|3
Derrick Jones Jr.|United States|3
Desmond Mason|United States|3
Devean George|United States|3
Dick Ricketts|United States|3
Dickey Simpkins|United States|3
Don MacLean|United States|3
Don Meineke|United States|3|Monk Meineke
Don Nelson|United States|3|Don Nelson Sr
Dorell Wright|United States|3
Doug Collins|United States|3
Ed Macauley|United States|3
Eddy Curry|United States|3
Ernie DiGregorio|United States|3|Ernie D
Fat Lever|United States|3
Frank Ramsey|United States|3
Frank Saul|United States|3|Pep Saul
Frank Selvy|United States|3
Fred Hetzel|United States|3
Fred Jones|United States|3
Gene Conley|United States|3
Gene Guarilia|United States|3
Gene Melchiorre|United States|3
Geoff Petrie|United States|3
George Yardley|United States|3
Gerald Green|United States|3
Gerald Henderson Sr|United States|3|Gerald Henderson
Glenn Robinson III|United States|3
Hamidou Diallo|United States|3
Harold Miner|United States|3
Herb Williams|United States|3
Hot Rod Hundley|United States|3|Rod Hundley
Howie Shannon|United States|3
Isaac Austin|United States|3
Isaiah Rider|United States|3
Jalen Rose|United States|3
Jamaal Wilkes|United States|3|Silk Wilkes; Keith Wilkes
James Edwards|United States|3
James Jones|United States|3
James Lang|United States|3
Jason Kapono|United States|3
Jayson Williams|United States|3
Jeff Hornacek|United States|3
Jeremy Evans|United States|3
Jim Barnes|United States|3|Bad News Barnes
Jim Loscutoff|United States|3
Jim Pollard|United States|3
Jimmy Walker|United States|3
Joe Barry Carroll|United States|3
Joe Fulks|United States|3
Joe Harris|United States|3
John Long|United States|3
John Lucas II|United States|3|John Lucas
John Paxson|United States|3
John Salley|United States|3
Jonathan Bender|United States|3
Jud Buechler|United States|3
Kenny Walker|United States|3
Kent Benson|United States|3
Keshad Johnson|United States|3
Kevin Duckworth|United States|3
Kevin Johnson|United States|3
Kevin Willis|United States|3
Kevon Looney|United States|3
Korleone Young|United States|3
Kurt Rambis|United States|3
Kurt Thomas|United States|3
LaRue Martin|United States|3
Larry Siegfried|United States|3
Leon Smith|United States|3
Mac McClung|United States|3
Mario Elie|United States|3
Mark Jackson|United States|3
Mark Price|United States|3
Mark Workman|United States|3
Martell Webster|United States|3
Maurice Stokes|United States|3
Max Zaslofsky|United States|3
Michael Carter-Williams|United States|3|MCW
Michael Cooper|United States|3
Micheal Ray Richardson|United States|3
Mitch Kupchak|United States|3
Nat Hickey|United States|3
Ndudi Ebi|Nigeria|3
Neil Johnston|United States|3
Obi Toppin|United States|3
Otis Thorpe|United States|3
Ousmane Cisse|Mali|3
Patrick McCaw|United States|3
Paul Arizin|United States|3
Paul Silas|United States|3
Pervis Ellison|United States|3
Phil Ford|United States|3
Quentin Richardson|United States|3
Randy Brown|United States|3
Randy Smith|United States|3
Ray Felix|United States|3
Rick Mahorn|United States|3
Ricky Sánchez|Puerto Rico|3
Robert Swift|United States|3
Rony Seikaly|United States|3
Ryan Anderson|United States|3
Sam Perkins|United States|3
Satch Sanders|United States|3|Tom Sanders
Scott Skiles|United States|3
Scott Williams|United States|3
Sebastian Telfair|United States|3
Si Green|United States|3|Sihugo Green
Sidney Wicks|United States|3
Slater Martin|United States|3
Stacey King|United States|3
Terrence Ross|United States|3
Terry Dischinger|United States|3
Terry Porter|United States|3
Tim Legler|United States|3
Travis Outlaw|United States|3
Vern Mikkelsen|United States|3
Voshon Lenard|United States|3
Walter Davis|United States|3
Wesley Matthews|United States|3
Whitey Skoog|United States|3|Myer Skoog
Will Perdue|United States|3
Willie Naulls|United States|3
Woody Sauldsberry|United States|3
`,
);
