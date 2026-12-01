/* The Daily Order: collectible troop cards.
   Each card belongs to an era, so a 1781 horseman and a 1940 tank never share a stat line.
   Stats run 1 to 5: Speed, Punch (hitting power), Protection, Range. */
const CARDS = [
  // Cowpens, 1781
  {id:'militia1781', set:'cowpens', name:'Patriot militia', era:'American Revolution, 1781', t:'inf-blk', side:'g', st:[3,2,1,3],
   good:'Aimed fire from a good position', beat:'Bayonet charges, cavalry in the open',
   fact:'Many were frontier men who shot well but carried no bayonets, so a charge was their nightmare.'},
  {id:'cont1781', set:'cowpens', name:'Continental regulars', era:'American Revolution, 1781', t:'hvy-blk', side:'g', st:[2,4,3,3],
   good:'Holding a line, volley fire, the bayonet', beat:'Being hit from the side or rear',
   fact:'Years of drill made them a match for British regulars by 1781.'},
  {id:'drag1781', set:'cowpens', name:'Continental light dragoons', era:'American Revolution, 1781', t:'cav-blk', side:'g', st:[5,3,2,1],
   good:'Charging troops already in disorder', beat:'Steady infantry with bayonets fixed',
   fact:'At Cowpens, William Washington led only around a hundred horsemen.'},
  {id:'redcoat1781', set:'cowpens', name:'British line infantry', era:'American Revolution, 1781', t:'inf-blk', side:'t', st:[2,4,3,3],
   good:'The bayonet charge', beat:'Losing formation, fire from the flanks',
   fact:'Trained to fire, then close fast with the bayonet before the enemy could reload.'},
  {id:'legion1781', set:'cowpens', name:'British Legion dragoons', era:'American Revolution, 1781', t:'cav-blk', side:'t', st:[5,4,2,1],
   good:'Riding down troops who break and run', beat:'Formed infantry, rough ground',
   fact:'A Loyalist unit raised in America and led by Banastre Tarleton.'},
  // Sedan, 1940
  {id:'panzer1940', set:'sedan', name:'Panzer division', era:'Second World War, 1940', t:'arm', side:'g', st:[5,4,4,3],
   good:'Fast, deep advances through a gap', beat:'Rivers, anti-tank guns, running out of fuel',
   fact:'Many German tanks in 1940 were lighter than French ones. Speed and radios made the difference.'},
  {id:'stuka1940', set:'sedan', name:'Stuka dive bomber', era:'Second World War, 1940', t:'stuka', side:'g', st:[4,4,1,5],
   good:'Precise strikes on small targets, shock', beat:'Fighter planes, anti-aircraft fire',
   fact:'Some carried sirens, nicknamed the Jericho trumpet, that wailed as they dived.'},
  {id:'pio1940', set:'sedan', name:'Assault engineers', era:'Second World War, 1940', t:'inf', side:'g', st:[3,3,2,2],
   good:'Crossing rivers, clearing bunkers', beat:'Machine guns while out on open water',
   fact:'At Sedan they crossed the Meuse in rubber boats.'},
  {id:'res1940', set:'sedan', name:'French reservist infantry', era:'Second World War, 1940', t:'inf', side:'t', st:[1,2,3,3],
   good:'Holding prepared positions', beat:'Air attack, sudden shock',
   fact:'Many were older men, recently called up, with little recent training.'},
  {id:'bunker1940', set:'sedan', name:'River bunkers', era:'Second World War, 1940', t:'bunker', side:'t', st:[1,3,5,4],
   good:'Covering a river crossing', beat:'Precise bombing, engineers working round the side',
   fact:'Several bunkers in the Sedan sector were still unfinished in May 1940.'},
  // The Nile, 1798
  {id:'sol74_1798', set:'nile', name:'74-gun ship of the line', era:'French Revolutionary Wars, 1798', t:'ship', side:'g', st:[3,4,4,4],
   good:'Broadsides, fighting in a line', beat:'Being fired on from both sides at once',
   fact:'The workhorse of the age. Almost all of Nelson\'s fleet at the Nile were 74s.'},
  {id:'orient1798', set:'nile', name:'First-rate flagship', era:'French Revolutionary Wars, 1798', t:'ship', side:'t', st:[1,5,5,4],
   good:'Overwhelming firepower', beat:'Fire on board, being swarmed',
   fact:'L\'Orient carried about 120 guns, one of the biggest warships afloat.'},
  {id:'battery1798', set:'nile', name:'Shore battery', era:'French Revolutionary Wars, 1798', t:'art', side:'t', st:[1,3,4,4],
   good:'Guarding a channel close by', beat:'Ships that stay out of its range',
   fact:'The guns on Aboukir Island had little effect on the battle.'}
,
  // Waterloo, 1815
  {id:'redcoat1815', set:'waterloo', name:'British line infantry', era:'Napoleonic Wars, 1815', t:'inf-blk', side:'g', st:[2,4,3,3],
   good:'Volley fire from a steady line or square', beat:'Massed guns firing at a line in the open',
   fact:'At Waterloo many battalions lay down behind the ridge to shelter from the French guns.'},
  {id:'guards1815', set:'waterloo', name:'Foot Guards', era:'Napoleonic Wars, 1815', t:'hvy-blk', side:'g', st:[2,4,4,3],
   good:'Holding a strongpoint, close-range volleys', beat:'Being worn down with no relief',
   fact:'Guardsmen held the walled farm of Hougoumont all day.'},
  {id:'heavycav1815', set:'waterloo', name:'British heavy cavalry', era:'Napoleonic Wars, 1815', t:'cav-blk', side:'g', st:[4,5,2,1],
   good:'Charging infantry caught in column', beat:'Losing control and riding too far',
   fact:'The Union and Household Brigades broke a French infantry corps, then paid heavily for chasing too far.'},
  {id:'prussian1815', set:'waterloo', name:'Prussian infantry', era:'Napoleonic Wars, 1815', t:'inf-blk', side:'g', st:[3,3,3,3],
   good:'Arriving on the enemy\'s flank', beat:'Long marches on muddy roads',
   fact:'Blücher\'s men marched for hours on soaked roads to reach the battle.'},
  {id:'ligne1815', set:'waterloo', name:'French line infantry', era:'Napoleonic Wars, 1815', t:'inf-blk', side:'t', st:[3,3,3,3],
   good:'Attacking in dense columns', beat:'Volley fire, cavalry on the flank',
   fact:'Veterans of many campaigns, trained to attack in deep columns.'},
  {id:'cuirass1815', set:'waterloo', name:'Cuirassiers', era:'Napoleonic Wars, 1815', t:'cav-blk', side:'t', st:[4,5,4,1],
   good:'Riding down infantry caught out of formation', beat:'Infantry squares',
   fact:'Armoured heavy cavalry. Thousands charged the allied squares at Waterloo without breaking them.'},
  {id:'garde1815', set:'waterloo', name:'Imperial Guard', era:'Napoleonic Wars, 1815', t:'hvy-blk', side:'t', st:[2,5,4,3],
   good:'Deciding a battle at the right moment', beat:'Close-range fire from a hidden line',
   fact:'Napoleon\'s veteran elite. Their retreat at Waterloo broke the whole French army.'},
  {id:'gun1815', set:'waterloo', name:'Field artillery', era:'Napoleonic Wars, 1815', t:'art', side:'t', st:[1,5,2,5],
   good:'Smashing any line it can see', beat:'Targets hidden behind a crest',
   fact:'Napoleon trained as an artillery officer and loved massed guns.'}
,
  // Hastings, 1066
  {id:'knight1066', set:'hastings', name:'Norman knight', era:'Norman Conquest, 1066', t:'cav', side:'g', st:[4,4,3,1],
   good:'Charging troops caught on open ground', beat:'Uphill charges into a solid shield wall',
   fact:'Mounted warriors with lances and swords. England had almost no cavalry of its own.'},
  {id:'archer1066', set:'hastings', name:'Norman archer', era:'Norman Conquest, 1066', t:'arch', side:'g', st:[3,2,1,4],
   good:'Shooting into a crowded line', beat:'Shields, and shooting uphill',
   fact:'The Bayeux Tapestry shows archers playing a part in the final stage of the battle.'},
  {id:'normfoot1066', set:'hastings', name:'Norman foot soldier', era:'Norman Conquest, 1066', t:'hvy', side:'g', st:[2,3,3,1],
   good:'Pressing home an attack', beat:'Axes and spears from higher ground',
   fact:'Many wore mail shirts and carried long, kite-shaped shields.'},
  {id:'housecarl1066', set:'hastings', name:'Housecarls', era:'Norman Conquest, 1066', t:'hvy', side:'t', st:[2,5,4,1],
   good:'Holding a shield wall, the two-handed axe', beat:'Being lured away from the line',
   fact:'Professional warriors who fought with fearsome two-handed axes.'},
  {id:'fyrd1066', set:'hastings', name:'The fyrd', era:'Norman Conquest, 1066', t:'spr', side:'t', st:[2,2,2,1],
   good:'Filling out the shield wall', beat:'Chasing an enemy who only seems beaten',
   fact:'Part-time soldiers called up from the shires.'},
  // Battle of Britain, 1940
  {id:'hurricane1940', set:'britain', name:'Hawker Hurricane', era:'Second World War, 1940', t:'plane', side:'g', st:[4,4,3,2],
   good:'Attacking bombers and their close escort', beat:'Bf 109s coming down from above',
   fact:'Park\'s orders sent Hurricanes against the bombers and close escort while Spitfires took the fighter screen.'},
  {id:'spitfire1940', set:'britain', name:'Supermarine Spitfire', era:'Second World War, 1940', t:'plane', side:'g', st:[5,4,3,2],
   good:'Climbing to fight the escorts', beat:'Being caught low and slow',
   fact:'Park\'s orders sent Spitfires up against the German fighter screen.'},
  {id:'wing1940', set:'britain', name:'The Duxford big wing', era:'Second World War, 1940', t:'plane', side:'g', st:[3,5,3,2],
   good:'Hitting a raid with several squadrons at once', beat:'Time: it took too long to form up',
   fact:'On 15 September Douglas Bader led five squadrons from Duxford over London.'},
  {id:'bomber1940', set:'britain', name:'German bomber formation', era:'Second World War, 1940', t:'bomber', side:'t', st:[3,4,3,5],
   good:'Hitting airfields and cities by day', beat:'Fighters, once the escort has turned for home',
   fact:'Heinkels, Dorniers and Junkers bombers all flew against Britain in 1940.'},
  {id:'bf109_1940', set:'britain', name:'Messerschmitt Bf 109', era:'Second World War, 1940', t:'plane', side:'t', st:[5,4,3,2],
   good:'Diving on enemy fighters', beat:'Fuel: London was at the limit of its range',
   fact:'On 15 September, German fighters turned back near London as their fuel ran low.'},
  {id:'bf110_1940', set:'britain', name:'Messerschmitt Bf 110', era:'Second World War, 1940', t:'plane', side:'t', st:[3,4,3,3],
   good:'Long range and heavy guns', beat:'Agile single-engined fighters',
   fact:'A twin-engined heavy fighter, built to escort bombers at long range.'}
,
  // Gaugamela, 331 BC
  {id:'companion331', set:'gaugamela', name:'Companion cavalry', era:'Wars of Alexander, 331 BC', t:'cav', side:'g', st:[5,5,3,1],
   good:'A wedge charge into a gap', beat:'Formed pikes, being surrounded',
   fact:'Alexander led them in person, and at Gaugamela they rode straight at Darius.'},
  {id:'phalanx331', set:'gaugamela', name:'Macedonian phalanx', era:'Wars of Alexander, 331 BC', t:'hvy', side:'g', st:[1,5,4,1],
   good:'A wall of long pikes from the front', beat:'Being hit from the side, keeping pace',
   fact:'At Gaugamela a second line stood behind the first, ready to turn around if surrounded.'},
  {id:'thessal331', set:'gaugamela', name:'Thessalian cavalry', era:'Wars of Alexander, 331 BC', t:'cav', side:'g', st:[4,4,3,1],
   good:'Holding a flank against heavy pressure', beat:'Being outnumbered for too long',
   fact:'They fought on the left under Parmenion and were holding their own when Alexander returned.'},
  {id:'javelin331', set:'gaugamela', name:'Javelin men', era:'Wars of Alexander, 331 BC', t:'arch', side:'g', st:[4,2,1,3],
   good:'Killing chariot drivers, screening', beat:'Cavalry on open ground',
   fact:'At Gaugamela they hit the chariot horses, seized the reins and killed the drivers.'},
  {id:'chariot331', set:'gaugamela', name:'Scythed chariots', era:'Wars of Alexander, 331 BC', t:'cav', side:'t', st:[5,4,1,1],
   good:'Charging over flat, cleared ground', beat:'Javelins, lanes opened in the line',
   fact:'Darius had the plain leveled so they could charge.'},
  {id:'guard331', set:'gaugamela', name:'Persian royal guard', era:'Wars of Alexander, 331 BC', t:'hvy', side:'t', st:[2,4,3,2],
   good:'Standing around the king', beat:'A charge that breaks through to the king',
   fact:'When Darius fled, the Persian center collapsed.'},
  {id:'pcav331', set:'gaugamela', name:'Persian cavalry', era:'Wars of Alexander, 331 BC', t:'cav', side:'t', st:[4,3,2,2],
   good:'Wrapping around a shorter line', beat:'Leaving a gap when they ride out',
   fact:'At Gaugamela they were drawn so far out that a gap opened beside Darius.'}
,
  // Marathon, 490 BC
  {id:'hoplite490', set:'marathon', name:'Athenian hoplites', era:'Greco-Persian Wars, 490 BC', t:'hvy', side:'g', st:[2,4,5,1],
   good:'Pushing in a tight block of shields and spears', beat:'Arrows while crossing open ground',
   fact:'Citizen soldiers who paid for their own bronze armour and big round shields.'},
  {id:'plataean490', set:'marathon', name:'Plataean hoplites', era:'Greco-Persian Wars, 490 BC', t:'hvy', side:'g', st:[2,4,5,1],
   good:'Holding the end of the line, hitting a flank', beat:'Being outflanked themselves',
   fact:'About a thousand men from the small town of Plataea, the only Greeks who came to help Athens.'},
  {id:'sparabara490', set:'marathon', name:'Persian infantry', era:'Greco-Persian Wars, 490 BC', t:'inf', side:'t', st:[3,3,2,4],
   good:'Volleys of arrows from behind a wall of wicker shields', beat:'Heavy infantry at close quarters',
   fact:'Their best men stood in the center at Marathon, and broke through the thin Athenian middle.'},
  {id:'parcher490', set:'marathon', name:'Persian archers', era:'Greco-Persian Wars, 490 BC', t:'arch', side:'t', st:[3,2,1,5],
   good:'Shooting down an enemy as it crosses open ground', beat:'An enemy who reaches them fast',
   fact:'Persian armies relied on archery. The Athenians ran the last stretch to get through it.'},
  {id:'levy490', set:'marathon', name:'Persian wing troops', era:'Greco-Persian Wars, 490 BC', t:'spr', side:'t', st:[3,2,2,2],
   good:'Filling out a long line', beat:'Deep ranks of armoured hoplites',
   fact:'Weaker troops than the center. Both wings broke when the deep Athenian wings hit them.'}
,
  // Little Bighorn, 1876
  {id:'warrior1876', set:'bighorn', name:'Lakota and Cheyenne horsemen', era:'Great Sioux War, 1876', t:'cav', side:'g', st:[5,3,2,3],
   good:'Fast moves over ground they know well', beat:'Charging soldiers dug in on a hilltop',
   fact:'Some carried repeating rifles, which could fire far faster than the soldiers\' single-shot carbines.'},
  {id:'defender1876', set:'bighorn', name:'Camp defenders', era:'Great Sioux War, 1876', t:'cav', side:'g', st:[4,3,3,3],
   good:'Holding a river crossing in front of their homes', beat:'Being drawn away from the camp',
   fact:'Accounts say only a small group met Custer\'s men at the ford at first. Many more soon joined them.'},
  {id:'trooper1876', set:'bighorn', name:'7th Cavalry trooper', era:'Great Sioux War, 1876', t:'cav', side:'t', st:[3,3,2,3],
   good:'Fighting dismounted in a tight position', beat:'Being split up and surrounded',
   fact:'Armed with single-shot Springfield carbines and Colt revolvers. Many were new recruits.'},
  {id:'pack1876', set:'bighorn', name:'Pack train', era:'Great Sioux War, 1876', t:'truck', side:'t', st:[1,1,1,1],
   good:'Carrying the reserve ammunition', beat:'Keeping up with fast-moving cavalry',
   fact:'Custer\'s last message asked Benteen to come quickly and bring the ammunition packs.'}
,
  // El Alamein, 1942
  {id:'dummy1942', set:'alamein', name:'Dummy tanks', era:'Second World War, 1942', t:'arm', side:'g', st:[1,1,1,1],
   good:'Fooling enemy pilots and their cameras', beat:'Anyone who gets close enough to touch them',
   fact:'Built from wood, canvas and paint. Real tanks in the north were dressed up to look like trucks.'},
  {id:'sherman1942', set:'alamein', name:'British armour', era:'Second World War, 1942', t:'arm', side:'g', st:[3,4,4,3],
   good:'Pushing through a gap once one is cleared', beat:'Mines and dug-in anti-tank guns',
   fact:'The Eighth Army had over 1,000 tanks at Alamein, including new American Shermans.'},
  {id:'tommy1942', set:'alamein', name:'Eighth Army infantry', era:'Second World War, 1942', t:'inf', side:'g', st:[2,3,3,3],
   good:'Clearing minefields at night, holding ground', beat:'Tanks caught them in the open',
   fact:'Men from Britain, Australia, New Zealand, South Africa and India fought in the Eighth Army.'},
  {id:'gun1942', set:'alamein', name:'Field artillery', era:'Second World War, 1942', t:'art', side:'g', st:[1,5,2,5],
   good:'A huge barrage on a known target', beat:'Being spotted and bombed',
   fact:'The opening barrage on 23 October used about a thousand guns.'},
  {id:'panzer1942', set:'alamein', name:'Axis armour', era:'Second World War, 1942', t:'arm', side:'t', st:[4,4,4,3],
   good:'Fast counterattacks against a break-in', beat:'Running out of fuel',
   fact:'German and Italian tanks were short of fuel, so every move north or south was costly.'},
  {id:'axisinf1942', set:'alamein', name:'Axis infantry', era:'Second World War, 1942', t:'inf', side:'t', st:[2,3,4,3],
   good:'Holding positions behind deep minefields', beat:'Huge barrages, being cut off',
   fact:'They waited behind huge minefields that the Germans called the Devil\'s Gardens.'}
,
  // Salamis, 480 BC
  {id:'trireme480', set:'salamis', name:'Greek trireme', era:'Greco-Persian Wars, 480 BC', t:'gal', side:'g', st:[3,4,3,1],
   good:'Ramming in a tight line', beat:'Being surrounded in open water',
   fact:'Rowed by about 170 oarsmen in three banks, with a bronze ram at the bow.'},
  {id:'marine480', set:'salamis', name:'Athenian hoplites', era:'Greco-Persian Wars, 480 BC', t:'hvy', side:'g', st:[2,4,5,1],
   good:'Fighting hand to hand on land or on deck', beat:'Anything at sea without a ship under them',
   fact:'At Salamis they crossed to Psyttaleia and destroyed the Persian troops landed there.'},
  {id:'phoenician480', set:'salamis', name:'Phoenician warship', era:'Greco-Persian Wars, 480 BC', t:'gal', side:'t', st:[4,3,3,2],
   good:'Fast turns and skilled crews in open water', beat:'A cramped channel with no room to turn',
   fact:'Phoenician crews were the best sailors in the Persian navy.'},
  {id:'ionian480', set:'salamis', name:'Ionian squadron', era:'Greco-Persian Wars, 480 BC', t:'gal', side:'t', st:[3,3,3,2],
   good:'Seamanship, local knowledge of Greek waters', beat:'Fighting fellow Greeks with little reason to',
   fact:'Greek-speaking subjects of Persia, from the cities of the Asian coast.'}
,
  // Alesia, 52 BC
  {id:'legion52', set:'alesia', name:'Roman legionaries', era:'Gallic Wars, 52 BC', t:'hvy', side:'g', st:[2,4,4,2],
   good:'Digging, building and holding fortifications', beat:'Being stretched thin along miles of wall',
   fact:'Every legionary was a builder too. At Alesia they dug miles of ditches and walls in weeks.'},
  {id:'germcav52', set:'alesia', name:'German cavalry', era:'Gallic Wars, 52 BC', t:'cav', side:'g', st:[5,4,2,1],
   good:'Fast rides round a flank, hitting from behind', beat:'Fighting on foot inside a fort',
   fact:'Horsemen hired from across the Rhine. They won several fights for Caesar in 52 BC.'},
  {id:'gaul52', set:'alesia', name:'Gallic warriors', era:'Gallic Wars, 52 BC', t:'inf', side:'t', st:[3,4,2,2],
   good:'Fierce massed attacks', beat:'Ditches, traps and walls, being hit from behind',
   fact:'Caesar claimed a relief army of a quarter of a million. Modern historians think it was smaller.'},
  {id:'picked52', set:'alesia', name:'Vercassivellaunus\'s picked men', era:'Gallic Wars, 52 BC', t:'spr', side:'t', st:[3,4,3,1],
   good:'A hard blow on a weak point', beat:'Being caught between two attacks',
   fact:'They marched round in the night to attack the hill camp, the weakest part of the outer wall.'}
,
  // Kursk, 1943
  {id:'t34_1943', set:'kursk', name:'T-34 tank', era:'Second World War, 1943', t:'arm', side:'g', st:[4,3,3,3],
   good:'Fast, tough and built in huge numbers', beat:'Heavy German tanks at long range',
   fact:'The backbone of the Soviet tank force. Its crews tried to close in fast against heavier German tanks.'},
  {id:'atgun1943', set:'kursk', name:'Anti-tank strongpoint', era:'Second World War, 1943', t:'art', side:'g', st:[1,4,4,4],
   good:'Killing tanks from hidden positions', beat:'Being bypassed, heavy bombardment',
   fact:'Guns were grouped together with mines in front so they could fire on the same tank at once.'},
  {id:'rifle1943', set:'kursk', name:'Soviet rifle troops', era:'Second World War, 1943', t:'inf', side:'g', st:[2,3,3,3],
   good:'Holding deep trench lines', beat:'Tanks in the open',
   fact:'The Central and Voronezh Fronts held the bulge with well over a million men between them.'},
  {id:'tiger1943', set:'kursk', name:'Tiger and Panther tanks', era:'Second World War, 1943', t:'arm', side:'t', st:[2,5,5,5],
   good:'Knocking out enemy tanks from far away', beat:'Breakdowns, mines, being swarmed up close',
   fact:'Germany delayed the attack for weeks so more of these new tanks could reach the front.'},
  {id:'panzer1943', set:'kursk', name:'Panzer division', era:'Second World War, 1943', t:'arm', side:'t', st:[4,4,4,3],
   good:'Breaking through a narrow front', beat:'Deep minefields and anti-tank belts',
   fact:'In the north, the German attack gained only a few kilometres before it stalled.'}
,
  // Yorktown, 1781
  {id:'frinf1781', set:'yorktown', name:'French regulars', era:'American Revolution, 1781', t:'inf-blk', side:'g', st:[2,4,3,3],
   good:'Long marches, siege work, storming a fort', beat:'Being far from supplies',
   fact:'Rochambeau\'s army marched with Washington\'s all the way from New York to Virginia.'},
  {id:'frfleet1781', set:'yorktown', name:'De Grasse\'s fleet', era:'American Revolution, 1781', t:'ship', side:'g', st:[3,4,4,4],
   good:'Closing a bay, beating off a rescue', beat:'Time: it could only stay until mid-October',
   fact:'It sailed from the Caribbean with 28 warships and 3,200 soldiers.'},
  {id:'rnfleet1781', set:'yorktown', name:'British fleet', era:'American Revolution, 1781', t:'ship', side:'t', st:[3,4,4,4],
   good:'Moving armies along the coast, bringing supplies', beat:'Being outnumbered at the decisive moment',
   fact:'After the Battle of the Capes, it went back to New York to refit, leaving Cornwallis cut off.'}
,
  // Rorke's Drift, 1879
  {id:'b24_1879', set:'rorke', name:'B Company, 24th Foot', era:'Anglo-Zulu War, 1879', t:'inf', side:'g', st:[2,3,3,4],
   good:'Aimed rifle fire from behind a wall', beat:'Being caught in the open by far bigger numbers',
   fact:'Most of the defenders were men of B Company, 2nd Battalion, 24th Regiment of Foot, under Lieutenant Bromhead.'},
  {id:'nnc1879', set:'rorke', name:'Natal Native Contingent', era:'Anglo-Zulu War, 1879', t:'spr', side:'g', st:[3,2,1,1],
   good:'Scouting and filling out a line', beat:'Facing a Zulu army with few guns of their own',
   fact:'Only some carried guns. At Rorke\'s Drift the rest waited in the cattle kraal with spears, and the whole company ran as the Zulus came near.'},
  {id:'zulu1879', set:'rorke', name:'Zulu warriors', era:'Anglo-Zulu War, 1879', t:'spr', side:'t', st:[4,4,1,1],
   good:'Fast marches and fierce hand to hand fighting', beat:'Rifles behind a wall, across open ground',
   fact:'The regiments at Rorke\'s Drift had not fought at Isandlwana, and had marched about 30 kilometres that day.'},
  {id:'zmark1879', set:'rorke', name:'Zulu marksmen', era:'Anglo-Zulu War, 1879', t:'inf', side:'t', st:[2,2,2,3],
   good:'Firing down from high ground', beat:'Hitting anything at long range with old guns',
   fact:'Their aim was poor, but they killed five of the 17 defenders who died.'}
,
  // Vicksburg, 1863
  {id:'unioninf1863', set:'vicksburg', name:'Union infantry corps', era:'American Civil War, 1863', t:'inf', side:'g', st:[3,3,2,3],
   good:'Long marches, living off the country, digging in', beat:'Storming earthworks head on',
   fact:'Grant\'s men marched about 70 miles down the Louisiana side before they ever crossed the river.'},
  {id:'gunboat1863', set:'vicksburg', name:'River gunboats', era:'American Civil War, 1863', t:'ship', side:'g', st:[3,4,4,3],
   good:'Pounding river forts, carrying an army across a river', beat:'Heavy guns high on a bluff in daylight',
   fact:'On the night of 16 April 1863, Porter ran seven gunboats past the Vicksburg guns.'},
  {id:'ucav1863', set:'vicksburg', name:'Union cavalry raiders', era:'American Civil War, 1863', t:'cav', side:'g', st:[5,2,1,2],
   good:'Long raids that pull the enemy off balance', beat:'Swamps, and guns on high ground',
   fact:'Grierson\'s raid rode through central Mississippi while Grant got ready to cross the river.'},
  {id:'battery1863', set:'vicksburg', name:'Bluff batteries', era:'American Civil War, 1863', t:'art', side:'t', st:[1,5,4,5],
   good:'Sinking ships from high above the river', beat:'Fast ships on a dark night',
   fact:'Its guns earned Vicksburg the nickname "the Gibraltar of the Confederacy".'},
  {id:'csinf1863', set:'vicksburg', name:'Confederate infantry', era:'American Civil War, 1863', t:'inf', side:'t', st:[3,3,3,3],
   good:'Holding earthworks', beat:'Being caught between two armies',
   fact:'About 29,000 of them marched out and surrendered at Vicksburg on 4 July 1863.'},
  // Teutoburg Forest, AD 9
  {id:'german9', set:'teutoburg', name:'Germanic warriors', era:'Roman-Germanic Wars, AD 9', t:'spr', side:'g', st:[4,3,1,2],
   good:'Moving fast and unseen through forest and bog', beat:'A Roman battle line on open ground',
   fact:'Warriors from several tribes fought together here, among them the Cherusci, the Bructeri and the Marsi.'},
  {id:'legion9', set:'teutoburg', name:'Roman legionaries', era:'Roman-Germanic Wars, AD 9', t:'hvy', side:'t', st:[2,4,4,2],
   good:'Fighting in formation on open ground', beat:'Being caught strung out on a narrow forest road',
   fact:'Legions XVII, XVIII and XIX were destroyed here. Rome never used those numbers for a legion again.'},
  {id:'romcav9', set:'teutoburg', name:'Roman cavalry', era:'Roman-Germanic Wars, AD 9', t:'cav', side:'t', st:[4,3,2,1],
   good:'Scouting and chasing a beaten enemy', beat:'Thick woods and narrow tracks',
   fact:'Numonius Vala fled with the horsemen and was caught and killed before he could reach the Rhine.'},
  {id:'baggage9', set:'teutoburg', name:'Baggage train', era:'Roman-Germanic Wars, AD 9', t:'truck', side:'t', st:[1,1,1,1],
   good:'Carrying everything an army needs for the winter', beat:'Mud, rain and ambushes',
   fact:'After the first attacks, the Romans burned or left behind most of their wagons.'}
,
  // Isandlwana, 1879
  {id:'zchest1879', set:'isandlwana', name:'Zulu regiments', era:'Anglo-Zulu War, 1879', t:'spr', side:'g', st:[4,4,1,1],
   good:'Fast marches and fierce hand to hand fighting', beat:'Rifle volleys across open ground',
   fact:'The Zulu army covered over 80 kilometres in five days to reach Isandlwana unseen.'},
  {id:'zhorn1879', set:'isandlwana', name:'Zulu horns', era:'Anglo-Zulu War, 1879', t:'spr', side:'g', st:[5,3,1,1],
   good:'Running round an enemy to cut off his escape', beat:'Being stopped before the circle closes',
   fact:'In the horns of the buffalo, the young men ran in the horns, while older men waited in reserve in the loins.'},
  {id:'b24i1879', set:'isandlwana', name:'British firing line', era:'Anglo-Zulu War, 1879', t:'inf', side:'t', st:[2,3,2,5],
   good:'Volleys of rifle fire at long range', beat:'Being spread too thin, far from support',
   fact:'Pulleine sent the companies of the 24th Regiment out into a long firing line, far in front of the tents.'},
  {id:'rgun1879', set:'isandlwana', name:'British field guns', era:'Anglo-Zulu War, 1879', t:'art', side:'t', st:[1,4,2,5],
   good:'Shooting into a crowded charge', beat:'Being outflanked with no infantry close by',
   fact:'The camp had two 7-pounder guns. Both were lost in the battle.'},
  {id:'nmh1879', set:'isandlwana', name:'Durnford\'s horsemen', era:'Anglo-Zulu War, 1879', t:'cav', side:'t', st:[4,2,2,4],
   good:'Scouting fast and shooting from the saddle', beat:'Running out of ammunition far from camp',
   fact:'A troop of these horsemen, under Lieutenant Raw, found the Zulu army in its hiding place.'},
  {id:'nnci1879', set:'isandlwana', name:'Natal Native Contingent', era:'Anglo-Zulu War, 1879', t:'spr', side:'t', st:[3,2,1,1],
   good:'Scouting and filling out a line', beat:'Facing a big Zulu army with few guns',
   fact:'Only about one man in ten carried a firearm. Many left the field as the Zulus came on.'}
,
  // Blenheim, 1704
  {id:'redcoat1704', set:'blenheim', name:'British foot', era:'War of the Spanish Succession, 1704', t:'inf', side:'g', st:[2,3,2,3],
   good:'Steady volleys by platoons', beat:'Storming a village packed with defenders',
   fact:'About a third of the first British brigade to attack Blenheim village was killed or wounded.'},
  {id:'allyhorse1704', set:'blenheim', name:'Allied cavalry', era:'War of the Spanish Succession, 1704', t:'cav', side:'g', st:[4,4,2,1],
   good:'Charging in tight squadrons, with infantry close behind', beat:'Musket fire from behind walls',
   fact:'By 5 pm Marlborough had 81 squadrons in the center, nine of them taken from Cutts.'},
  {id:'cuirassier1704', set:'blenheim', name:'Imperial cuirassiers', era:'War of the Spanish Succession, 1704', t:'cav', side:'g', st:[3,5,3,1],
   good:'Heavy charges by armored horsemen', beat:'Infantry squares that stand firm',
   fact:'Count Fugger\'s brigade hit Marsin\'s squadrons from the side and threw them back in disorder.'},
  {id:'gendarme1704', set:'blenheim', name:'French cavalry', era:'War of the Spanish Succession, 1704', t:'cav', side:'t', st:[4,4,2,1],
   good:'Charging an enemy still struggling over a stream', beat:'Fighting with no infantry beside them',
   fact:'Many of the French horsemen who fled the center drowned in the Danube.'},
  {id:'frenchfoot1704', set:'blenheim', name:'French infantry', era:'War of the Spanish Succession, 1704', t:'inf', side:'t', st:[2,3,3,3],
   good:'Holding villages behind barricades', beat:'Being packed too tight to move',
   fact:'About 10,000 French infantry surrendered in Blenheim village at the end of the day.'},
  {id:'irish1704', set:'blenheim', name:'Irish Brigade', era:'War of the Spanish Succession, 1704', t:'inf', side:'t', st:[3,4,2,3],
   good:'Fierce counterattacks out of a village', beat:'Fresh battalions pushing back',
   fact:'These Irish soldiers in French service, known as the Wild Geese, cut down Holstein-Beck\'s brigades at Oberglau.'}
,
  // Bannockburn, 1314
  {id:'schiltron1314', set:'bannockburn', name:'Scottish schiltron', era:'Scottish Wars of Independence, 1314', t:'spr', side:'g', st:[2,3,3,1],
   good:'Stopping knights with a wall of long spears', beat:'Archers shooting into the packed block',
   fact:'On the first day, Moray\'s schiltron stopped about 300 English horsemen on open ground.'},
  {id:'keith1314', set:'bannockburn', name:'Keith\'s horsemen', era:'Scottish Wars of Independence, 1314', t:'cav', side:'g', st:[5,3,2,1],
   good:'Speed and surprise against men on foot', beat:'Charging armored knights head on',
   fact:'About 500 of them, under Sir Robert Keith, were the only Scottish cavalry at Bannockburn.'},
  {id:'knight1314', set:'bannockburn', name:'English knights', era:'Scottish Wars of Independence, 1314', t:'cav', side:'t', st:[4,5,4,1],
   good:'A full charge on open, firm ground', beat:'Soft, cramped ground with no room to charge',
   fact:'The Earl of Gloucester was killed leading the first English charge of the second day.'},
  {id:'longbow1314', set:'bannockburn', name:'English archers', era:'Scottish Wars of Independence, 1314', t:'arch', side:'t', st:[2,2,1,5],
   good:'Shooting into packed formations', beat:'Horsemen falling on them from the side',
   fact:'The poet Barbour wrote that if their shooting had gone on, it would have gone hard for the Scots.'},
  {id:'footman1314', set:'bannockburn', name:'English foot soldiers', era:'Scottish Wars of Independence, 1314', t:'inf', side:'t', st:[2,2,2,1],
   good:'Weight of numbers', beat:'Being stuck behind their own cavalry',
   fact:'On the cramped Carse, most of them never reached the fight.'}

,
  // Tannenberg, 1914
  {id:'francois1914', set:'tannenberg', name:'François\'s I Corps', era:'First World War, 1914', t:'inf', side:'g', st:[3,4,3,4],
   good:'Fast moves by train, then a hard blow on a flank', beat:'Attacking before its guns arrive',
   fact:'Its commander, Hermann von François, ignored orders to wheel north and drove east to cut the Russian road home.'},
  {id:'germcorps1914', set:'tannenberg', name:'German army corps', era:'First World War, 1914', t:'inf', side:'g', st:[2,4,3,4],
   good:'Long forced marches and attacks on a flank', beat:'Being caught alone by a bigger army',
   fact:'XVII Corps and I Reserve Corps marched south from facing one Russian army to strike the other.'},
  {id:'germcav1914', set:'tannenberg', name:'German cavalry screen', era:'First World War, 1914', t:'cav', side:'g', st:[5,2,1,3],
   good:'Watching and delaying a slow enemy', beat:'Holding off a whole army if it attacks',
   fact:'One cavalry division and some older troops were all that was left to watch Rennenkampf.'},
  {id:'russcorps1914', set:'tannenberg', name:'Russian army corps', era:'First World War, 1914', t:'inf', side:'t', st:[2,3,2,3],
   good:'Sheer numbers', beat:'Poor supply, and orders sent by radio without code',
   fact:'Samsonov had no codebook, so many of his orders went out in plain words that the Germans could read.'}

,
  // Dien Bien Phu, 1954
  {id:'vmart1954', set:'dienbienphu', name:'Viet Minh field guns', era:'First Indochina War, 1954', t:'art', side:'g', st:[1,5,4,4],
   good:'Firing straight at targets from hidden tunnels', beat:'Being caught in the open by planes',
   fact:'Guns of up to two tons were hauled through the jungle by hand, about seven nights for each gun.'},
  {id:'vmaa1954', set:'dienbienphu', name:'Anti-aircraft guns', era:'First Indochina War, 1954', t:'art', side:'g', st:[1,3,3,4],
   good:'Making every supply flight dangerous', beat:'Breaking bunkers on the ground',
   fact:'Most were of Soviet make, and they went after the runway and the planes that used it.'},
  {id:'vminf1954', set:'dienbienphu', name:'Viet Minh infantry division', era:'First Indochina War, 1954', t:'inf', side:'g', st:[3,4,2,2],
   good:'Night assaults from trenches dug up to the wire', beat:'Charging bunkers with no guns to help',
   fact:'The 312th Division took Béatrice on the first night of the attack, 13 March 1954.'},
  {id:'porter1954', set:'dienbienphu', name:'Porters', era:'First Indochina War, 1954', t:'truck', side:'g', st:[2,1,1,1],
   good:'Carrying food and shells over mountain trails', beat:'Being caught on open ground',
   fact:'Tens of thousands of them, with bicycles and carrying poles, kept the army supplied.'},
  {id:'fug1954', set:'dienbienphu', name:'French Union strongpoint', era:'First Indochina War, 1954', t:'inf', side:'t', st:[1,3,4,3],
   good:'Holding bunkers behind barbed wire', beat:'Hidden guns it cannot find',
   fact:'The strongpoints had names like Béatrice, Gabrielle, Huguette and Isabelle.'},
  {id:'dakota1954', set:'dienbienphu', name:'French air supply', era:'First Indochina War, 1954', t:'plane', side:'t', st:[4,1,1,5],
   good:'Flying in everything the camp needs', beat:'A runway under shellfire',
   fact:'After 14 March the airstrip was closed for good, and supplies had to come down by parachute.'}
,
  // Leuthen, 1757
  {id:'prinf1757', set:'leuthen', name:'Prussian infantry', era:'Seven Years\' War, 1757', t:'inf', side:'g', st:[3,4,3,3],
   good:'Fast marches and quick changes of formation', beat:'Attacking a much bigger army head on',
   fact:'At Leuthen ammunition wagons followed the lines, so the attack never stopped for want of cartridges.'},
  {id:'prcav1757', set:'leuthen', name:'Prussian cavalry', era:'Seven Years\' War, 1757', t:'cav', side:'g', st:[5,4,2,1],
   good:'Charging into the side of an enemy that has not seen it', beat:'Earthworks full of grenadiers',
   fact:'Driesen\'s squadrons waited behind the Sophienberg until the Austrian cavalry turned its side to them.'},
  {id:'prart1757', set:'leuthen', name:'Heavy guns', era:'Seven Years\' War, 1757', t:'art', side:'g', st:[1,5,2,4],
   good:'Battering a line from a hilltop', beat:'Being caught alone on the move',
   fact:'The soldiers called these 12-pounders Brummers. From the Butterberg they pounded the new Austrian line at Leuthen.'},
  {id:'austinf1757', set:'leuthen', name:'Austrian line infantry', era:'Seven Years\' War, 1757', t:'inf', side:'t', st:[2,3,3,3],
   good:'Holding villages, walls and earthworks', beat:'A surprise attack on the end of a long line',
   fact:'At Leuthen the Austrian line stretched about 8 km, and its reserves were marched to the wrong end.'},
  {id:'austcav1757', set:'leuthen', name:'Austrian cavalry', era:'Seven Years\' War, 1757', t:'cav', side:'t', st:[4,4,2,1],
   good:'Big, fresh charges', beat:'Hidden horsemen striking its side',
   fact:'Its commander Lucchesi was killed by a cannonball early in his last charge.'}
,
  // Ain Jalut, 1260
  {id:'mamluk1260', set:'ainjalut', name:'Mamluk horsemen', era:'Mongol invasions, 1260', t:'cav', side:'g', st:[4,4,3,4],
   good:'Shooting and charging from horseback', beat:'Being caught out on open ground',
   fact:'At Ain Jalut they handed a Mongol army its first true defeat.'},
  {id:'mongol1260', set:'ainjalut', name:'Mongol horse archers', era:'Mongol invasions, 1260', t:'cav', side:'t', st:[5,3,2,5],
   good:'Speed, arrows and the fake retreat', beat:'An enemy that knows their tricks',
   fact:'A Persian chronicle has Kitbuqa refuse to flee: better to die with a good name than to run in disgrace.'},
  {id:'mongolally1260', set:'ainjalut', name:'Mongol allies', era:'Mongol invasions, 1260', t:'spr', side:'t', st:[3,2,2,2],
   good:'Adding numbers to a Mongol army', beat:'Staying loyal when the battle turns',
   fact:'Georgian, Armenian and Syrian troops rode with Kitbuqa. Some of the Syrians are said to have left him during the battle.'},
  // Sekigahara, 1600
  {id:'ashigaru1600', set:'sekigahara', name:'Arquebus gunners', era:'Sekigahara, 1600', t:'inf', side:'g', st:[2,4,1,4],
   good:'Volleys from behind fences and lines', beat:'Rain that soaks the powder',
   fact:'Before the campaign, Ieyasu bought large numbers of Tanegashima matchlock guns.'},
  {id:'akazonae1600', set:'sekigahara', name:'Ii Naomasa\'s red cavalry', era:'Sekigahara, 1600', t:'cav', side:'g', st:[4,4,3,1],
   good:'Being first into the fight', beat:'Gunfire while chasing a beaten enemy',
   fact:'Ii Naomasa\'s men wore red armour. He opened the battle with a charge into Ukita\'s line, and was later wounded by a Shimazu bullet.'},
  {id:'eastsam1600', set:'sekigahara', name:'Eastern samurai', era:'Sekigahara, 1600', t:'inf', side:'g', st:[3,4,3,2],
   good:'Long, hard pushing fights', beat:'An enemy above them on a hill',
   fact:'Fukushima Masanori\'s well-drilled men wore down Ukita\'s, many of whom were newly hired masterless samurai.'},
  {id:'westsam1600', set:'sekigahara', name:'Western samurai', era:'Sekigahara, 1600', t:'inf', side:'t', st:[3,4,3,2],
   good:'Holding a line behind fences', beat:'Allies who change sides',
   fact:'Ukita Hideie brought about 17,000 men, the biggest Western force in the valley.'},
  {id:'koba1600', set:'sekigahara', name:'Kobayakawa\'s army', era:'Sekigahara, 1600', t:'inf', side:'t', st:[3,4,3,2],
   good:'Deciding a battle from a hilltop', beat:'Being made to choose',
   fact:'About 15,600 men under an 18-year-old lord who had secretly offered to change sides.'},
  {id:'mori1600', set:'sekigahara', name:'The Mori army', era:'Sekigahara, 1600', t:'inf', side:'t', st:[2,4,3,2],
   good:'Threatening an enemy from behind', beat:'A commander who will not move',
   fact:'Asked three times to attack, the Mori\'s front commander said they were not ready: they were having lunch.'}
,
  // Operation Focus, 1967
  {id:'mirage1967', set:'focus', name:'Israeli strike jets', era:'Six-Day War, 1967', t:'jet', side:'g', st:[5,4,2,3],
   good:'Fast, low attacks on airfields', beat:'Being caught on its own runway',
   fact:'All but 12 of Israel\'s nearly 200 jets flew in the opening strike.'},
  {id:'crews1967', set:'focus', name:'IAF ground crews', era:'Six-Day War, 1967', t:'crate', side:'g', st:[1,1,2,1],
   good:'Turning jets round in minutes', beat:'Nothing, as long as the jets come back',
   fact:'They refuelled and rearmed a returning jet in about seven and a half minutes.'},
  {id:'mig1967', set:'focus', name:'Egyptian MiG-21s', era:'Six-Day War, 1967', t:'jet', side:'t', st:[5,3,1,3],
   good:'Climbing fast to meet raiders', beat:'Being caught parked in the open',
   fact:'At 7:40 on 5 June nearly all Egyptian pilots were at breakfast. By mid-morning about 90 of some 120 MiG-21s were destroyed or badly damaged.'},
  {id:'tu16_1967', set:'focus', name:'Egyptian Tu-16 bombers', era:'Six-Day War, 1967', t:'bomber', side:'t', st:[2,4,2,5],
   good:'Long-range bombing', beat:'A raid on its own airfield',
   fact:'All 30 of them were lost on the first morning.'},
  {id:'radar1967', set:'focus', name:'Egyptian radar', era:'Six-Day War, 1967', t:'bunker', side:'t', st:[1,1,3,5],
   good:'Seeing high jets from far away', beat:'Jets flying very low, from the sea',
   fact:'It watched mainly east, toward Israel. Jets coming in very low from the sea stayed under it.'},
  // Myeongnyang, 1597
  {id:'panokseon1597', set:'myeongnyang', name:'Panokseon warship', era:'Imjin War, 1597', t:'ship', side:'g', st:[2,4,5,4],
   good:'Cannon fire from a high, sturdy deck', beat:'Being surrounded and boarded in open water',
   fact:'Yi had 13 of them at Myeongnyang. None was lost.'},
  {id:'refugee1597', set:'myeongnyang', name:'Refugee boats', era:'Imjin War, 1597', t:'gal', side:'g', st:[2,1,1,1],
   good:'Making a small fleet look big from far off', beat:'Anything that comes close',
   fact:'About 100 of them were placed far behind Yi\'s line on the day of the battle.'},
  {id:'sekibune1597', set:'myeongnyang', name:'Sekibune warships', era:'Imjin War, 1597', t:'ship', side:'t', st:[4,3,2,2],
   good:'Grappling and boarding', beat:'Cannon at close range, in a narrow channel',
   fact:'These middle-sized ships led the Japanese attack, because the big ones could not fit in the shallow strait.'},
  {id:'jpfleet1597', set:'myeongnyang', name:'Japanese main fleet', era:'Imjin War, 1597', t:'gal', side:'t', st:[2,3,3,2],
   good:'Sheer numbers', beat:'A strait too narrow to use them',
   fact:'Yi counted 133 warships coming at him. Hundreds of supply ships followed behind.'},
  // Chancellorsville, 1863
  {id:'jackson1863', set:'chancellorsville', name:'Jackson\'s corps', era:'American Civil War, 1863', t:'inf', side:'g', st:[4,4,3,3],
   good:'Long, fast marches and surprise attacks', beat:'Confusion in the dark',
   fact:'On 2 May about 28,000 of them marched about 12 miles round the Union army in a single day.'},
  {id:'anv1863', set:'chancellorsville', name:'Confederate infantry', era:'American Civil War, 1863', t:'inf', side:'g', st:[3,4,3,3],
   good:'Holding a line against bigger numbers', beat:'Being spread too thin',
   fact:'About 13,000 of them held Hooker\'s 70,000 in place while Jackson marched.'},
  {id:'stuart1863', set:'chancellorsville', name:'Stuart\'s cavalry', era:'American Civil War, 1863', t:'cav', side:'g', st:[5,2,2,3],
   good:'Scouting and screening a march', beat:'Dug-in infantry',
   fact:'Stuart\'s riders found that the western end of Hooker\'s line was tied to nothing.'},
  {id:'potomac1863', set:'chancellorsville', name:'Army of the Potomac', era:'American Civil War, 1863', t:'inf', side:'t', st:[3,4,4,3],
   good:'Big numbers and plenty of guns', beat:'A commander who loses his nerve',
   fact:'About 130,000 men, more than twice Lee\'s army.'},
  {id:'xicorps1863', set:'chancellorsville', name:'XI Corps', era:'American Civil War, 1863', t:'inf', side:'t', st:[3,3,3,3],
   good:'Holding a line facing the right way', beat:'An attack from the side',
   fact:'Howard\'s corps faced south. Jackson\'s men came out of the woods from the west.'},
  // Megiddo, 1918
  {id:'dmc1918', set:'megiddo', name:'Desert Mounted Corps', era:'First World War, 1918', t:'cav', side:'g', st:[5,3,2,2],
   good:'Riding deep behind a broken line', beat:'Machine guns in steep, rocky hills',
   fact:'One of its divisions rode 70 miles in 34 hours, through the Musmus Pass to Afula and Beisan.'},
  {id:'xxi1918', set:'megiddo', name:'XXI Corps infantry', era:'First World War, 1918', t:'inf', side:'g', st:[2,4,3,3],
   good:'Breaking a trench line after a short, heavy bombardment', beat:'Keeping up with a fleeing enemy',
   fact:'At 4:30 a.m. on 19 September, 385 guns opened fire to start their attack near the coast.'},
  {id:'raf1918', set:'megiddo', name:'Royal Air Force', era:'First World War, 1918', t:'plane', side:'g', st:[5,3,1,5],
   good:'Bombing columns packed on a narrow road', beat:'Taking and holding ground',
   fact:'It routed the Seventh Army in the Wadi el Fara in about an hour. Lawrence wrote that the RAF lost four killed, and the Turks lost a corps.'},
  {id:'dummy1918', set:'megiddo', name:'Dummy camps', era:'First World War, 1918', t:'cav', side:'g', st:[1,1,1,1],
   good:'Fooling an enemy who is already looking that way', beat:'Anyone who comes close enough to see',
   fact:'There were 15,000 canvas horses stuffed with straw, and 142 fires were lit in empty camps every night.'},
  {id:'arab1918', set:'megiddo', name:'Arab Northern Army', era:'First World War, 1918', t:'cav', side:'g', st:[4,2,1,3],
   good:'Cutting railways far behind the enemy', beat:'A pitched battle against trained infantry',
   fact:'From 16 September it cut the railways around Deraa, the junction that fed the Ottoman armies.'},
  {id:'yildirim1918', set:'megiddo', name:'Ottoman infantry', era:'First World War, 1918', t:'inf', side:'t', st:[2,3,3,3],
   good:'Holding trenches in steep hills', beat:'Being cut off from its roads and railways',
   fact:'Tired, hungry and short of supplies by 1918. About 75,000 surrendered before Damascus fell.'},
  // Desert Storm, 1991
  {id:'viicorps1991', set:'desertstorm', name:'VII Corps', era:'Gulf War, 1991', t:'arm', side:'g', st:[4,5,5,4],
   good:'Huge armoured attacks across open desert', beat:'Minefields and trenches it has to drive straight into',
   fact:'About 1,500 tanks. It drove 160 miles and took 22,000 prisoners in four days.'},
  {id:'xviii1991', set:'desertstorm', name:'XVIII Airborne Corps', era:'Gulf War, 1991', t:'para', side:'g', st:[5,3,2,3],
   good:'Landing by helicopter far behind the enemy', beat:'Tanks in open desert',
   fact:'Its 101st Airborne Division made the largest air assault ever carried out in a single day.'},
  {id:'marines1991', set:'desertstorm', name:'Marines and Arab forces', era:'Gulf War, 1991', t:'inf', side:'g', st:[3,4,4,3],
   good:'Breaking through minefields and trenches', beat:'Being in two places at once',
   fact:'They crossed into Kuwait at 4 a.m. on 24 February and met little resistance.'},
  {id:'amph1991', set:'desertstorm', name:'Amphibious force', era:'Gulf War, 1991', t:'ship', side:'g', st:[2,3,3,4],
   good:'Holding enemy divisions in place just by being there', beat:'Mined, defended beaches',
   fact:'About 40 amphibious ships waited off Kuwait. The landing never came.'},
  {id:'air1991', set:'desertstorm', name:'Coalition air forces', era:'Gulf War, 1991', t:'jet', side:'g', st:[5,4,2,5],
   good:'Blinding an enemy before the ground war', beat:'Finishing off dug-in tank divisions alone',
   fact:'The air campaign began on 17 January 1991, more than five weeks before the ground war.'},
  {id:'iqfront1991', set:'desertstorm', name:'Iraqi frontline divisions', era:'Gulf War, 1991', t:'inf', side:'t', st:[1,2,3,3],
   good:'Waiting behind minefields for an attack from the front', beat:'An attack from where they are not looking',
   fact:'Their defences faced south and east, toward the border and the sea.'},
  {id:'rg1991', set:'desertstorm', name:'Republican Guard', era:'Gulf War, 1991', t:'arm', side:'t', st:[3,4,4,3],
   good:'Counter-attacks with Iraq\'s best tanks', beat:'Being hit from the side by a heavier force',
   fact:'At Medina Ridge on 27 February, one of its divisions lost about 60 tanks in 45 minutes.'}
];const CARD_SETS = {cowpens:['Cowpens, 1781',1], sedan:['Sedan, 1940',14], nile:['The Nile, 1798',17], waterloo:['Waterloo, 1815',28], hastings:['Hastings, 1066',4], britain:['Battle of Britain, 1940',8], gaugamela:['Gaugamela, 331 BC',9], marathon:['Marathon, 490 BC',13], bighorn:['Little Bighorn, 1876',29], alamein:['El Alamein, 1942',23], salamis:['Salamis, 480 BC',2], alesia:['Alesia, 52 BC',24], kursk:['Kursk, 1943',19], yorktown:['Yorktown, 1781',27], rorke:['Rorke\'s Drift, 1879',10], vicksburg:['Vicksburg, 1863',12], teutoburg:['Teutoburg Forest, AD 9',18], isandlwana:['Isandlwana, 1879',21], blenheim:['Blenheim, 1704',20], bannockburn:['Bannockburn, 1314',15], tannenberg:['Tannenberg, 1914',3], dienbienphu:['Dien Bien Phu, 1954',5], leuthen:['Leuthen, 1757',6], ainjalut:['Ain Jalut, 1260',7], sekigahara:['Sekigahara, 1600',11], focus:['Operation Focus, 1967',16], myeongnyang:['Myeongnyang, 1597',22], chancellorsville:['Chancellorsville, 1863',25], megiddo:['Megiddo, 1918',26], desertstorm:['Desert Storm, 1991',30]};
const CARD_KEY='pg-cards-v1';
const CARDBY = Object.fromEntries(CARDS.map(c=>[c.id,c]));
let OWNED = (()=>{ try{ return new Set(JSON.parse(localStorage.getItem(CARD_KEY)||'[]')); }catch(e){ return new Set(); } })();
function unlockCards(ids){ const nw=ids.filter(id=>CARDBY[id] && !OWNED.has(id)); nw.forEach(id=>OWNED.add(id)); try{ localStorage.setItem(CARD_KEY,JSON.stringify([...OWNED])); }catch(e){} return nw; }
const STAT_L=['Speed','Punch','Protection','Range'];

function toySvg(c,size=96){
  return `<svg viewBox="-20 -46 40 52" width="${size}" height="${(size*1.3).toFixed(1)}" aria-hidden="true"><ellipse cx="0" cy="1.5" rx="11" ry="3" fill="rgba(0,0,0,.25)"/><g transform="translate(0 ${/plane|stuka|bomber|jet/.test(c.t)?-8:0}) scale(${/ship|gal|carrier/.test(c.t)?.78:1.25})"><use href="#u-${c.t}" ${fillAttr({s:c.side})}/></g></svg>`;
}
/* ---------- the card: a collectible with a living picture ---------- */
const TYPE_L = t => /^(inf|inf-blk|inf-med|inf-mod|para)$/.test(t)?'Infantry':/^(hvy|hvy-blk)$/.test(t)?'Heavy infantry':/^spr$/.test(t)?'Spearmen':/^arch$/.test(t)?'Archers':/^cav|cav-blk$/.test(t)?'Cavalry':/^(art|art-ww|art-anc)$/.test(t)?'Artillery':t==='bunker'?'Fortification':/^arm/.test(t)?'Armour':/^(plane|stuka|bomber|jet)$/.test(t)?'Aircraft':/^(ship|ship-med|ship-ww|gal|carrier)$/.test(t)?'Warship':/^cmd/.test(t)?'Commander':/truck|wagon/.test(t)?'Transport':'Unit';
const ACT_OF = t => /^(art|art-ww|art-anc|bunker)$/.test(t)?'gun':/^arm/.test(t)?'tank':/^(plane|stuka|bomber|jet)$/.test(t)?'air':/^(ship|ship-med|ship-ww|gal|carrier)$/.test(t)?'sea':/^cav/.test(t)?'ride':/^arch$/.test(t)?'bow':/^(spr|hvy|cmd-anc)$/.test(t)?'thrust':/^cmd/.test(t)?'lead':/truck|wagon/.test(t)?'drive':'fire';
function cardArt(c){
  const a=ACT_OF(c.t), fill=c.side==='g'?'#5fb84a':'#e6b86c', ink='#1c1a17';
  const sea=a==='sea', air=a==='air';
  let bg=`<rect width="240" height="140" fill="${sea?'#bfe6f4':air?'#a9dcf2':'#cdebf6'}"/>`;
  if(air) bg+=`<g class="ca-cloud"><ellipse cx="60" cy="40" rx="26" ry="9" fill="#fff"/><ellipse cx="180" cy="26" rx="20" ry="7" fill="#fff"/><ellipse cx="150" cy="104" rx="30" ry="9" fill="#fff"/></g>`;
  else if(sea) bg+=`<rect y="88" width="240" height="52" fill="#46b3c4"/><path d="M0 88 H240" stroke="${ink}" stroke-width="2"/><g class="ca-waves" stroke="#2c8ea3" stroke-width="2" fill="none"><path d="M-20 104 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0"/><path d="M-12 122 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0"/></g>`;
  else bg+=`<path d="M0 84 Q60 66 120 80 T240 72 V140 H0Z" fill="#b6dc8a" stroke="${ink}" stroke-width="1.6"/><rect y="104" width="240" height="36" fill="#9ccc6e"/><path d="M0 104 H240" stroke="${ink}" stroke-width="2"/><g class="ca-ground" fill="#7fb257"><circle cx="30" cy="120" r="3"/><circle cx="96" cy="128" r="2.5"/><circle cx="170" cy="118" r="3"/><circle cx="214" cy="130" r="2.5"/></g>`;
  const sc = sea?2.6:air?2.4:3.1, ux = a==='ride'||a==='drive'?112:a==='air'?120:92, uy = sea?100:air?70:118;
  const unit=`<g class="ca-u"><g transform="translate(${ux} ${uy}) scale(${sc})"><ellipse cx="0" cy="1" rx="10" ry="2.6" fill="rgba(0,0,0,.2)"${sea||air?' opacity="0"':''}/><use href="#u-${c.t}" fill="${fill}" stroke="${ink}" stroke-width=".55" stroke-linejoin="round"/></g></g>`;
  const flash=(x,y,cls='')=>`<g transform="translate(${x} ${y})"><g class="ca-flash ${cls}"><path d="M0 -9 L3 -3 L10 -3 L4 1 L7 8 L0 4 L-7 8 L-4 1 L-10 -3 L-3 -3Z" fill="#ffd34d" stroke="${ink}" stroke-width="1.2"/></g></g>`;
  const smoke=(x,y,cls='')=>`<g transform="translate(${x} ${y})"><g class="ca-smoke ${cls}"><circle r="7" fill="#f2efe6" stroke="${ink}" stroke-width="1"/><circle cx="8" cy="-4" r="5.5" fill="#f2efe6" stroke="${ink}" stroke-width="1"/></g></g>`;
  let fx='';
  if(a==='fire') fx=flash(132,64)+smoke(146,60);
  else if(a==='thrust') fx=`<g transform="translate(150 62)"><g class="ca-spark"><path d="M0 -8 V8 M-8 0 H8 M-5 -5 L5 5 M5 -5 L-5 5" stroke="#ffd34d" stroke-width="2.4" stroke-linecap="round"/></g></g>`;
  else if(a==='bow') fx=`<g class="ca-arrow"><path d="M0 0 L16 0 M12 -3 L16 0 L12 3" stroke="${ink}" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>`;
  else if(a==='ride') fx=smoke(40,112,'dust')+smoke(22,116,'dust d2')+`<g class="ca-speed" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"><path d="M14 80 H40"/><path d="M6 92 H30"/></g>`;
  else if(a==='gun') fx=flash(150,90)+smoke(164,86)+`<circle class="ca-ball" cx="150" cy="90" r="4" fill="${ink}"/>`;
  else if(a==='tank') fx=flash(160,96)+smoke(174,92)+`<path class="ca-tracer" d="M160 96 H190" stroke="#ffd34d" stroke-width="3" stroke-linecap="round"/>`;
  else if(a==='sea') fx=flash(108,92,'f1')+flash(124,92,'f2')+flash(140,92,'f3')+smoke(150,84,'s1');
  else if(a==='air') fx=`<g class="ca-bomb"><ellipse cx="0" cy="0" rx="2.6" ry="5" fill="${ink}"/></g>`;
  else if(a==='lead') fx=`<g transform="translate(132 44)"><g class="ca-spark"><path d="M0 -8 V8 M-8 0 H8" stroke="#ffd34d" stroke-width="2.4" stroke-linecap="round"/></g></g>`;
  else if(a==='drive') fx=smoke(40,116,'dust')+smoke(24,118,'dust d2');
  return `<svg class="ca act-${a}" viewBox="0 0 240 140" aria-hidden="true">${bg}${unit}${fx}</svg>`;
}
function cardFace(c,opts={}){
  const own=OWNED.has(c.id) || opts.peek, idx=CARDS.indexOf(c)+1, pow=c.st.reduce((x,y)=>x+y,0)*10;
  if(!own) return `<div class="tcx locked"><div class="tcx-in"><header class="tcx-hd"><span class="tcx-nm">Locked card</span></header><div class="tcx-art">${toySvg(c,84)}</div><p class="tcx-fx">Play ${CARD_SETS[c.set][0]} to collect it.</p></div></div>`;
  return `<div class="tcx ${c.side}"><div class="tcx-in">
    <header class="tcx-hd"><span class="tcx-nm">${c.name}</span><span class="tcx-pw"><small>PWR</small>${pow}</span></header>
    <div class="tcx-art">${cardArt(c)}</div>
    <div class="tcx-ty">${TYPE_L(c.t)} · ${c.era}</div>
    <div class="tcx-ab"><b>Strong at</b><p>${c.good}</p></div>
    <div class="tcx-ab weak"><b>Beaten by</b><p>${c.beat}</p></div>
    <div class="tcx-st">${c.st.map((v,i)=>`<div><span>${STAT_L[i]}</span><b>${v}</b><i>${[1,2,3,4,5].map(k=>`<em class="${k<=v?'on':''}"></em>`).join('')}</i></div>`).join('')}</div>
    <p class="tcx-fx">${c.fact}</p>
    <footer class="tcx-ft"><span>${CARD_SETS[c.set][0]}</span><span>No. ${idx} of ${CARDS.length}</span></footer>
  </div></div>`;
}
function showCard(id,extra=''){
  const c=CARDBY[id]; if(!c) return;
  let m=$('#tcard'); if(!m){ m=document.createElement('div'); m.id='tcard'; m.className='tcard'; document.body.appendChild(m); }
  m.innerHTML=`<div class="tc-wrap" role="dialog" aria-label="${c.name}">${cardFace(c,{peek:true})}${extra}<button type="button" class="tc-x">Close</button></div>`;
  m.hidden=false; m.classList.remove('flip'); void m.offsetWidth; m.classList.add('flip');
}
function hideCard(){ const m=$('#tcard'); if(m) m.hidden=true; }
document.addEventListener('click',e=>{
  const m=$('#tcard'); if(!m||m.hidden) return;
  if(e.target.closest('.tc-x') || e.target===m){ hideCard(); return; }
},false);
document.addEventListener('keydown',e=>{ if(e.key==='Escape') hideCard(); });

/* ---------- the collection ---------- */
function releasedSets(){
  const out=new Set(); const n=window.todayN?todayN():0;
  for(let k=1;k<=n;k++){ const sc=window.scFor&&scFor(k); if(sc) out.add(sc.n); }
  return Object.entries(CARD_SETS).filter(([,v])=>out.has(v[1]));
}
function renderCards(){
  const sets=releasedSets(), keys=new Set(sets.map(([k])=>k));
  const pool=CARDS.filter(c=>keys.has(c.set)), own=pool.filter(c=>OWNED.has(c.id)).length;
  let h='';
  sets.slice().reverse().forEach(([k,[name]])=>{
    const cs=CARDS.filter(c=>c.set===k);
    h+=`<section class="cset"><h2>${name}<span>${cs.filter(c=>OWNED.has(c.id)).length}/${cs.length}</span></h2><div class="cgrid">${cs.map(c=>{ const o=OWNED.has(c.id); return `<button type="button" class="cmini ${o?c.side:'locked'}" data-card="${c.id}"><span class="cmi">${toySvg(c,58)}</span><b>${o?c.name:'Locked'}</b></button>`; }).join('')}</div></section>`;
  });
  const el=$('#cards');
  el.innerHTML=`<div class="pg2">${pgHead('Troop cards',`${own} of ${pool.length} collected. Finish an order to add its troops.`)}<div class="pbody">${h}</div></div>`;
  el.scrollTop=0;
}
$('#cards').addEventListener('click',e=>{
  if(e.target.closest('[data-home]')){ location.hash='home'; return; }
  const b=e.target.closest('[data-card]'); if(!b) return;
  const c=CARDBY[b.dataset.card];
  if(OWNED.has(c.id)) showCard(c.id); else { b.classList.add('nope'); setTimeout(()=>b.classList.remove('nope'),400); }
});
