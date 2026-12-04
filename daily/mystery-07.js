/* The Daily Order: mystery battles from day 27 (Myeongnyang).
   Positions are written for a 400 square board and stretched to the 600 tall board when loaded. */

PGD.mystery(22,{
  war:'Imjin War',
  general:'Yi Sun-sin',
  pitch:'You are <b>Admiral Yi Sun-sin</b>. Korea\'s navy has just been wiped out, and you have what is left: 13 warships. More than 130 Japanese warships are coming up the coast. Stop them getting past.',
  H:600,
  terrain(){
    let s=seaBg(600);
    s+=land('M0 0 H400 V180 Q330 208 250 248 Q200 262 150 248 Q80 196 0 165 Z','#9cab70');
    s+=land('M0 600 H400 V420 Q330 393 250 357 Q200 342 150 360 Q80 420 0 450 Z','#a9a86e');
    s+=hill(70,70,60,30,2)+hill(320,80,56,28,2)+hill(300,520,60,30,2)+hill(90,540,50,26,2);
    [0,1,2].forEach(k=>s+=`<path d="M${150+k*40} ${292+(k%2)*14} l22 0 m-6 -4 l6 4 l-6 4" stroke="#e8f4fa" stroke-width="2" fill="none" opacity=".7"/>`);
    s+=`<path d="M276 255 q8 -10 18 -4" fill="none" stroke="#5a4a35" stroke-width="1.4"/>`+house(70,198)+house(82,204,'#8a3a2a');
    s+=label(80,40,'Mainland',10)+label(300,570,'Jindo island',10)+label(200,276,'The narrows',9)+label(80,224,'Usuyeong',9)
      +label(292,384,'Byeokpajin',8)+label(360,318,'To the south coast',8)+label(36,330,'To the west coast',8);
    s+=compass(374,24);
    return s+end(600);
  },
  lead:'Autumn 1597. Japan has invaded Korea for the second time. A few weeks ago, while you were out of command, the Korean fleet was almost destroyed at Chilcheollyang. The king has given you back your command, and you have gathered 13 warships. He even told you to give up the navy and fight on land. You wrote back that you still have twelve ships, and you are still alive.',
  sit:'Morning, 26 October 1597, at the northern end of the Myeongnyang strait. The Japanese fleet is riding the current into the narrows toward you, more than 130 warships. Your 13 ships are at anchor. Your captains, shaken by the disaster weeks ago, are hanging back.',
  mett:{
    m:'Stop the Japanese fleet getting through the strait to the west coast.',
    e:'Over 130 warships, with hundreds of supply ships behind. Their crews like to grapple and board an enemy ship.',
    t:'The Myeongnyang strait, between Jindo island and the mainland, very narrow, with a current of about 10 knots that turns every three hours.',
    tr:'13 panokseon warships with cannon, about 100 refugee boats, and crews shaken by a recent disaster.',
    ti:'One day, and the current will not wait.'},
  ground:[['Key terrain','The narrows, where only a few ships can fight side by side.',[200,200,26]],
          ['Obstacle','The current, which runs hard one way, then turns and runs the other.',[260,200,30]],
          ['Avenue of approach','The way out to the west coast, behind your fleet.',[50,200,26]]],
  q:'The Japanese pour into the strait and your captains hang back. Which toy, sent where, holds the strait?',
  qs:'The enemy comes on: which toy goes where?',
  toys:[['ko_flag','Your flagship','your flagship'],['ko_ships','The other 12 ships','the other 12 ships'],['ko_refugee','Refugee boats','the refugee boats']],
  zones:[['mouth','Hold the mouth',165,200,18,'forward to the mouth of the strait, to hold it'],
         ['back','Back to Usuyeong',45,168,18,'back to Usuyeong, behind the strait'],
         ['deep','Into their fleet',300,210,18,'deep into the strait, among the Japanese fleet']],
  ans:{u:'ko_flag',z:'mouth'},
  start:{ko_flag:[110,200],ko_ships:[95,185],ko_refugee:[28,240],ko_yi:[110,218],jp_van:[250,200],jp_main:[330,195],jp_cmd:[290,222]},
  fbU:{ko_flag:'Right toy. Your captains will not go first. Your own ship can, and once they see it hold, they can follow.',
       ko_ships:'Not this toy. Their captains are already backing away. An order alone will not carry them forward: someone has to show them it can be done.',
       ko_refugee:'Not this toy. The refugee boats carry civilians. They make your fleet look bigger from far off, and that is all they can do.'},
  fbZ:{mouth:'Right place. At the mouth of the strait only a few Japanese ships can reach you at once, and each one meets your cannon.',
       back:'Pulling back opens the strait. The Japanese fleet comes through and has the open sea to surround you in.',
       deep:'Among the main fleet you are surrounded and boarded, and boarding is what their crews do best.'},
  fail:{
    'ko_flag@back':{u:{jp_van:[150,200]},fire:[['jp_van','ko_ships','musket'],['ko_ships','jp_van','broadside']],ko:[],idle:['$'],
      b:'Your flagship turns back, and so does the rest of your fleet. The Japanese vanguard comes out of the strait behind you, and the way to the west coast is open.'},
    'ko_flag@deep':{fire:[['jp_main','$','musket'],['$','jp_main','broadside'],['jp_van','$','musket']],ko:['$'],
      b:'Your flagship drives past the vanguard into the main fleet. Japanese ships close in from every side, grapple it and swarm aboard.'},
    'ko_ships@mouth':{fire:[['jp_van','$','musket'],['$','jp_van','broadside']],ko:[],
      b:'You signal the other ships forward and stay back yourself. Shaken after Chilcheollyang, the captains edge out, see the Japanese column coming, and back away again.'},
    'ko_ships@back':{u:{jp_van:[150,200]},fire:[['jp_van','ko_flag','musket'],['ko_flag','jp_van','broadside']],ko:[],idle:['$'],
      b:'Your 12 ships pull back to Usuyeong. Your flagship is left alone at anchor with no one behind it, and the Japanese vanguard comes on through the narrows.'},
    'ko_ships@deep':{fire:[['jp_van','$','musket'],['jp_main','$','musket'],['$','jp_van','broadside']],ko:['$'],
      b:'Your 12 ships push into the strait among the Japanese fleet. In the crowd they are grappled and boarded one by one.'},
    'ko_refugee@mouth':{fire:[['jp_van','$','musket']],ko:['$'],
      b:'The refugee boats row forward to the mouth of the strait. They have no cannon and no soldiers, and the Japanese vanguard shoots them to pieces.'},
    'ko_refugee@back':{u:{jp_van:[150,200]},fire:[['jp_van','ko_flag','musket'],['ko_flag','jp_van','broadside']],ko:[],idle:['$'],
      b:'The refugee boats pull back to Usuyeong. It changes nothing at the front, where your captains still hang back and the Japanese vanguard comes on.'},
    'ko_refugee@deep':{fire:[['jp_van','$','musket'],['jp_main','$','musket']],ko:['$'],
      b:'The refugee boats row into the strait. They have no way to fight, and the Japanese ships sink or take them.'}},
  /* Three decisions (see tools/FORMAT.md). Decision 2 is the puzzle above.
     Every zone is a real move: none sits where one of your toys already stands. Texts stay inside the scenes and sources.
     The map is drawn with the strait running left to right: its northern end, where Yi fought, is on the left. */
  stepsLive:true,
  steps:[
    {start:{ko_flag:[270,232],ko_ships:[285,222],ko_refugee:[300,240],ko_yi:[262,242],jp_van:[380,200],jp_main:[392,175],jp_cmd:[392,222]},
     after:[0,1],
     qs:'They are coming: where do you wait?',
     sit:'October 1597. Your 13 ships are at Byeokpajin, on Jindo island, on the near side of the Myeongnyang strait. The Japanese fleet is gathering along the coast, and it means to get through the strait to the west coast.',
     q:'Where does your fleet wait for them?',
     intel:[['The enemy','Over 130 warships, with many more supply ships. Their crews fight best by boarding.'],
            ['The strait','Very narrow, so ships can only enter a few at a time. Its current runs at about 10 knots and turns every three hours. North of the strait the water is calmer.'],
            ['Your fleet','13 warships with cannon, and about 100 refugee boats that have followed you.']],
     toys:[['ko_flag','Your flagship','your flagship'],['ko_ships','The other 12 ships','the other 12 ships'],['ko_refugee','Refugee boats','the refugee boats']],
     zones:[['usu','Behind strait',90,185,20,'through the strait to Usuyeong, at its far end'],
            ['meet','Out to meet them',340,208,18,'out along the coast to meet the Japanese fleet'],
            ['narrows','In the narrows',200,205,18,'into the narrows, to anchor in the middle of the strait']],
     ans:{u:['ko_flag','ko_ships','ko_refugee'],z:'usu'},
     hint:{z:'Where would only a few of their ships at a time be able to reach you, with calm water under your own?'},
     fbU:{ko_flag:'Right toy. The whole fleet goes together. The question is where.',
          ko_ships:'Right toy. The whole fleet goes together. The question is where.',
          ko_refugee:'Right toy. The whole fleet goes together. The question is where.'},
     fbZ:{usu:'Right place. With so few ships you cannot fight with the strait at your back. Wait at the far end, and they have to come through it to reach you.',
          meet:'In open water 130 ships surround 13 and board them, the way your fleet was lost at Chilcheollyang.',
          narrows:'In the middle of the strait the current runs at 10 knots. Your ships would be fighting the water as well as the enemy.'},
     fail:{usu:{ko:[],idle:['$']},
           meet:{ko:[],fire:[['jp_van','$','musket'],['$','jp_van','broadside']]},
           narrows:{ko:[],idle:['$']}}},
    {after:[2,3],
     hint:{u:'Your captains are frightened. Who can show them it can be done?',z:'Hold the place where only a few of them can reach you at once, but do not go in among them.'},
     intel:[['Your captains','Shaken after Chilcheollyang. They are already backing away.'],
            ['The enemy','Middle-sized warships lead the way, because the big ones cannot fit in the shallow strait. Behind them the strait is packed.'],
            ['The current','Running toward you now. In about three hours it will turn.']]},
    {from:3, after:[4,5],
     qs:'The current turns: where do you go?',
     sit:'Hours later. Your ships have joined the fight beside you, and a Japanese commander has been killed. Now the current turns. The Japanese ships packed in the narrows start to drift backward and crash into each other.',
     q:'Where does your fleet go now?',
     intel:[['The strait','Crammed with Japanese ships that cannot steer in the turning current.'],
            ['Beyond the strait','The rest of the Japanese fleet, hundreds of ships counting the supply ships, out in open water.'],
            ['The clock','The current turns again in a few hours.']],
     toys:[['ko_flag','Your flagship','your flagship'],['ko_ships','The other 12 ships','the other 12 ships'],['ko_refugee','Refugee boats','the refugee boats']],
     zones:[['jam','Into the jam',230,186,18,'into the jammed Japanese ships in the narrows'],
            ['chase','Chase to sea',368,226,18,'right through the strait, to chase them out to open sea'],
            ['home','Back to Usuyeong',60,168,18,'back to Usuyeong, to rest']],
     ans:{u:['ko_flag','ko_ships'],z:'jam'},
     hint:{u:'Which of these can fight?',z:'Where are they weakest right now, and for how long?'},
     fbU:{ko_flag:'Right toy. Your warships go in together. The question is where.',
          ko_ships:'Right toy. Your warships go in together. The question is where.',
          ko_refugee:'Not this toy. The refugee boats carry civilians, with no cannon and no soldiers.'},
     fbZ:{jam:'Right place. They are packed together and helpless in the current. Every shot hits something.',
          chase:'Out past the strait the rest of their fleet is waiting in open water, where it can surround you.',
          home:'This is the moment you held on for. In a few hours the current turns again and it is gone.'},
     fail:{jam:{ko:[],fire:[['$','jp_van','broadside']]},
           chase:{ko:[],fire:[['jp_main','$','musket'],['$','jp_main','broadside']]},
           home:{ko:[],idle:['$']}}}],
  clues:[
    {cat:'m',t:'The captains',b:'Your flagship is at the front. Behind you, the other captains are backing away, still shaken by the disaster at Chilcheollyang.'},
    {cat:'e',card:'sekibune1597'},
    {cat:'e',t:'The narrows',b:'The strait is so narrow that only a few Japanese ships can come at you at once. Behind them it is packed.'},
    {cat:'tr',card:'panokseon1597'},
    {cat:'m',t:'Show them',b:'Your captains will not lead. Take your own ship forward to the mouth of the strait and hold it there, so they can see it can be done.'}],
  deduce:[['The captains are frightened and hanging back.','Your own ship has to go first.'],
          ['Only a few enemy ships fit in the narrows at once.','Hold the mouth of the strait.'],
          ['Among their main fleet you would be boarded.','Do not go in deep.']],
  scenes:(()=>{
    const S=[], at=(prev,ch)=>Object.assign({},prev,ch);
    let p={ko_flag:[270,232],ko_ships:[285,222],ko_refugee:[300,240],ko_yi:[262,242],jp_van:[380,200],jp_main:[392,175],jp_cmd:[392,222]};
    const add=(s,ch,o)=>{ p=at(p,ch); S.push(Object.assign({s,u:at(p,{})},o)); };
    add(0,{ko_flag:[95,195],ko_ships:[80,180],ko_refugee:[28,240],ko_yi:[95,212]},
      {a:[['g',270,232,100,196],['g',285,222,84,182]],t:'Behind the strait',
       b:'On 25 October you take your ships north through the strait to Usuyeong. With so few ships, you will not fight with the strait at your back. About 100 refugee boats are placed far behind your line, to make your fleet look bigger.'});
    add(0,{ko_flag:[110,200],ko_ships:[95,185],ko_yi:[110,218],jp_van:[250,200],jp_main:[330,195],jp_cmd:[290,222]},
      {a:[['t',380,200,254,200],['t',392,175,334,194]],t:'Into the strait',
       b:'Early on 26 October your scouts see the Japanese fleet at the southern end of the strait. You take your ships out to its northern end and drop anchor. The Japanese come into the narrows toward you, 133 warships by your count.'});
    add(1,{ko_flag:[165,200],ko_yi:[165,218],ko_ships:[72,180],jp_van:[215,200]},
      {a:[['g',110,200,162,200]],t:'Alone',
       b:'Your flagship goes forward to meet them. The other captains hold back, and some look ready to run. For a long time only your ship fights, firing its cannon and arrows into the Japanese ships crowding toward it.',
       fire:[['ko_flag','jp_van','broadside'],['jp_van','ko_flag','musket']]});
    add(1,{ko_ships:[150,185],jp_cmd:[215,222,'ko']},
      {a:[['g',72,180,146,184],['t',290,222,218,222]],t:'An Wi comes',
       b:'You call your captains up and shame them. An Wi brings his ship in first, then Kim Eung-ham and the rest. A Japanese commander\'s body in red silk is pulled from the water, and his head is hung up for the Japanese fleet to see. Kurushima Michifusa, who led their vanguard, is killed.',
       fire:[['ko_flag','jp_cmd','arrows'],['ko_ships','jp_van','broadside'],['jp_van','ko_ships','musket']]});
    add(2,{ko_flag:[215,200],ko_yi:[215,218],ko_ships:[205,184],jp_van:[240,200,'ko'],jp_main:[300,195]},
      {a:[['g',165,200,212,200],['g',150,185,202,184]],t:'The current turns',
       b:'The current turns. The Japanese ships drift backward and crash into each other. With drums beating, you order the attack. Your ships ram and shoot into the jam, and 31 Japanese warships are smashed.',
       fire:[['ko_flag','jp_van','broadside'],['ko_ships','jp_van','ram'],['ko_flag','jp_main','broadside']]});
    add(2,{jp_main:[400,190,'exit'],ko_flag:[60,192],ko_yi:[60,210],ko_ships:[50,176],ko_refugee:[24,236]},
      {t:'Thirteen ships',
       b:'The Japanese fleet pulls back out of the strait. You have not lost a single ship. At nightfall, with the current still strong and the odds still huge, you take your fleet north to safety. For today, the Japanese fleet has been stopped.'});
    return S;
  })(),
  video:{id:'5TA5gb1beqo',t:'Imjin War: Why Japan\'s Samurai Couldn\'t Win on the Water',ch:'Kings and Generals',v:3204870},
  sources:[['Wikipedia: Battle of Myeongnyang','https://en.wikipedia.org/wiki/Battle_of_Myeongnyang'],
           ['National Institute of Korean History: The Battle of Myeongnyang (Korean)','https://contents.history.go.kr/mobile/kc/view.do?levelId=kc_i302300'],
           ['Wikipedia: Yi Sun-sin','https://en.wikipedia.org/wiki/Yi_Sun-sin'],
           ['Academy of Korean Studies, Korea100: The Battle of Myeongnyang and Yi Sun-sin','https://dh.aks.ac.kr/Korea100/wiki/index.php/The_Battle_of_Myeongnyang_and_Yi_Sun-sin']],
  cards:{ko_flag:'panokseon1597',ko_ships:'panokseon1597',ko_refugee:'refugee1597',jp_van:'sekibune1597',jp_main:'jpfleet1597'}
});

PGD.mystery(25,{
  war:'American Civil War',
  general:'Robert E. Lee',
  pitch:'You are <b>Robert E. Lee</b>. A Union army more than twice your size has slipped across the river behind you, and another sits in front of you. Beat them both before they close the trap.',
  H:600,
  terrain(){
    let s=felt('#8fa064',600);
    s+=trees(251,110,[0,300,195,500],()=>true,['#2f5a24','#3b6b2b','#2a4f20']);
    s+=river('M0 90 Q150 105 260 180 Q330 225 400 210',14);
    s+=road('M0 318 L400 300')+road('M200 300 L180 600')+road('M190 300 L190 150')+road('M290 307 L290 198');
    s+=house(200,300)+house(212,306,'#8a3a2a')+house(350,300)+house(358,306,'#8a3a2a')+house(362,296)+house(290,312,'#efe3c4');
    s+=label(200,282,'Chancellorsville',9)+label(352,326,'Fredericksburg',9)+label(290,330,'Salem Church',8)+label(80,450,'The Wilderness',11)
      +label(110,78,'Rappahannock River',9)+label(176,140,'U.S. Ford',8)+label(300,186,'Banks Ford',8)+label(170,350,'Hazel Grove',8);
    s+=compass(26,570);
    return s+end(600);
  },
  lead:'Spring 1863. Your army holds the heights behind Fredericksburg, along the Rappahannock River. The Union general Joseph Hooker has rebuilt his army and made a clever plan: part of it crosses near you, while most of it marches upstream, crosses there, and comes at you from behind. He says his plans are perfect.',
  sit:'Night, 1 May 1863. You marched west to meet Hooker, and he pulled back into a ring of earthworks around Chancellorsville, deep in the forest called the Wilderness. Your cavalry chief, J.E.B. Stuart, has news: the far western end of Hooker\'s line is not anchored on anything.',
  mett:{
    m:'Beat Hooker\'s army before its two halves can trap you between them.',
    e:'About 70,000 men dug in around Chancellorsville, and about 40,000 more under Sedgwick at Fredericksburg.',
    t:'The Wilderness: thick young forest with few roads, where big armies are hard to move and guns are hard to use.',
    tr:'About 60,000 men in all. Two divisions are away in southern Virginia.',
    ti:'Days at most. Sedgwick can come up behind you at any time.'},
  ground:[['Key terrain','The western end of Hooker\'s line, facing south and not tied to any river or hill.',[70,205,30]],
          ['Obstacle','The Wilderness, thick forest that hides whoever moves through it.',[120,280,40]],
          ['Avenue of approach','Forest roads running south and west, out of sight of the Union army.',[130,330,30]]],
  q:'Hooker is dug in and twice your size. Which toy, sent where, beats him?',
  qs:'Hooker is dug in: which toy goes where?',
  toys:[['cs_jack','Jackson\'s corps','Jackson\'s corps'],['cs_stuart','Stuart\'s cavalry','Stuart\'s cavalry'],['cs_lee','McLaws and Anderson','McLaws\'s and Anderson\'s divisions']],
  zones:[['flank','His open end',45,222,20,'on a long, hidden march round to the open western end of Hooker\'s line'],
         ['front','Straight at him',200,226,18,'straight at Hooker\'s earthworks at Chancellorsville'],
         ['river','His river end',232,150,18,'round the eastern end of his line, between Hooker and the river']],
  ans:{u:'cs_jack',z:'flank'},
  start:{cs_jack:[230,222],cs_lee:[240,205],cs_early:[355,230],cs_stuart:[230,265],cs_cmd:[270,240],us_hook:[180,195],us_xi:[80,200],us_sedg:[385,175],us_cmd:[190,175]},
  fbU:{cs_jack:'Right toy. Jackson\'s corps is big enough to break an army corps and fast enough to get there in a day.',
       cs_stuart:'Not this toy. Horsemen can find the open end and screen the march. They cannot break a corps of infantry by themselves.',
       cs_lee:'Not this toy. McLaws and Anderson are what holds Hooker in place. Move them, and nothing stands between Hooker and the rest of your army.'},
  fbZ:{flank:'Right place. The western end of his line faces the wrong way and is tied to nothing. Hit it from the side and it rolls up.',
       front:'Straight at earthworks, in thick forest, against twice your numbers, is a slaughter.',
       river:'That end of his line rests on the river. There is no open side to get round.'},
  fail:{
    'cs_jack@front':{fire:[['us_hook','$','musket'],['$','us_hook','musket']],ko:['$'],
      b:'Jackson\'s men push through the tangled woods straight at Hooker\'s earthworks. Union guns and rifles cut them down long before they reach the line.'},
    'cs_jack@river':{fire:[['us_hook','$','musket'],['$','us_hook','musket']],ko:[],
      b:'Jackson\'s men march across the front of Hooker\'s line toward the river. There is no open end there to hit, and Union troops fire into their column all the way.'},
    'cs_stuart@flank':{fire:[['us_xi','$','musket'],['$','us_xi','musket']],ko:[],
      b:'Stuart\'s horsemen ride round and find the open end of the Union line. But a cavalry raid cannot break a whole infantry corps, and the Union troops simply turn to face them.'},
    'cs_stuart@front':{fire:[['us_hook','$','musket']],ko:['$'],
      b:'Stuart\'s horsemen ride at Hooker\'s earthworks. In thick forest, against dug-in infantry, they are shot from their saddles.'},
    'cs_stuart@river':{fire:[['us_hook','$','musket']],ko:[],
      b:'Stuart\'s horsemen ride toward the river end of the Union line. It is tied to the river and held in strength, and they are driven off.'},
    'cs_lee@flank':{u:{us_hook:[240,215]},fire:[['us_hook','cs_jack','musket'],['cs_jack','us_hook','musket']],ko:[],idle:['$'],
      b:'McLaws and Anderson set off on the long march. That leaves Jackson alone in front of Hooker\'s army, and Hooker comes out of his earthworks to attack him.'},
    'cs_lee@front':{fire:[['us_hook','$','musket'],['$','us_hook','musket']],ko:['$'],
      b:'McLaws and Anderson attack Hooker\'s earthworks head on through the forest. Against twice their numbers, they are cut to pieces.'},
    'cs_lee@river':{u:{us_hook:[240,215]},fire:[['us_hook','$','musket'],['$','us_hook','musket'],['us_hook','cs_jack','musket']],ko:[],
      b:'McLaws and Anderson march toward the river end of Hooker\'s line. It is held in strength, and Hooker pushes out into the gap they leave behind.'}},
  /* Three decisions (see tools/FORMAT.md). Decision 2 is the puzzle above.
     Every zone is a real move: none sits where one of your toys already stands. Texts stay inside the scenes and sources.
     cs_lee stands for the divisions of McLaws and Anderson that marched west with Lee; on 3 May McLaws went east to Salem Church. */
  stepsLive:true,
  steps:[
    {start:{cs_jack:[330,250],cs_lee:[320,215],cs_early:[355,230],cs_stuart:[240,270],cs_cmd:[335,265],us_hook:[175,190],us_xi:[80,200],us_sedg:[385,175],us_cmd:[190,170]},
     after:[0,1],
     qs:'Hooker is behind you: where do you go?',
     sit:'30 April 1863. Stuart reports that most of Hooker\'s army has crossed the river upstream and gathered at Chancellorsville, in the Wilderness, behind your left. Another big Union force has crossed below Fredericksburg, in front of you.',
     q:'Which troops go where?',
     intel:[['Hooker','About 70,000 men at Chancellorsville, coming toward your rear.'],
            ['Sedgwick','About 40,000 men across the river below Fredericksburg, facing your lines.'],
            ['Your army','About 60,000 men. Early\'s division holds the heights at Fredericksburg.']],
     toys:[['cs_jack','Jackson\'s corps','Jackson\'s corps'],['cs_lee','McLaws and Anderson','McLaws\'s and Anderson\'s divisions'],['cs_early','Early\'s division','Early\'s division']],
     zones:[['west','West at Hooker',255,218,20,'west along the roads toward Hooker at Chancellorsville'],
            ['south','Back to Richmond',300,360,18,'south, back toward Richmond'],
            ['sedg','At Sedgwick',372,198,16,'against Sedgwick\'s troops below Fredericksburg']],
     ans:{u:['cs_jack','cs_lee'],z:'west'},
     hint:{u:'Someone has to stay and watch Sedgwick. Who is already in place to do it?',z:'Which Union force is the bigger danger, and what does Hooker expect you to do?'},
     fbU:{cs_jack:'Right toy. Most of your army has to go. The question is where.',
          cs_lee:'Right toy. Most of your army has to go. The question is where.',
          cs_early:'Not this toy. Early is the one to leave behind, on the heights at Fredericksburg, so Sedgwick cannot just walk into your rear.'},
     fbZ:{west:'Right place. Hooker expects you to run. Go straight at him before he is ready, and his plan falls apart.',
          south:'Retreat gives up northern Virginia without a fight and leaves Hooker free to choose the next move.',
          sedg:'Hooker\'s 70,000 men are the real danger. While you fight Sedgwick, they march into your back.'},
     fail:{west:{ko:[],idle:['$']},
           south:{ko:[],idle:['$']},
           sedg:{ko:[],fire:[['$','us_sedg','musket'],['us_sedg','$','musket']]}}},
    {after:[2,3,4],
     hint:{u:'This job needs a lot of infantry that can move fast.',z:'Look for the end of his line that is not tied to anything.'},
     intel:[['Hooker\'s line','Earthworks around Chancellorsville, about 70,000 men. One end rests on the river.'],
            ['The western end','Howard\'s XI Corps faces south, and its end is not anchored on anything.'],
            ['A hidden road','A local man knows a forest road that runs south and then west, out of sight of the Union army.']]},
    {from:4, start:{us_sedg:[345,195],cs_early:[358,248]}, after:[5,6],
     qs:'Sedgwick breaks through: where do you go?',
     sit:'3 May, late morning. Hooker has given up the crossroads at Chancellorsville and pulled back toward the river. But at Fredericksburg, Sedgwick has stormed the heights and pushed Early aside. Now Sedgwick is marching west along the Plank Road, into your rear.',
     q:'Which troops go where?',
     intel:[['Sedgwick','About 20,000 men coming west along the Plank Road. A single brigade is slowing him down near Salem Church.'],
            ['Hooker','Pulled back into a new ring of earthworks with the river behind him. He is not attacking.'],
            ['Your army','Jackson has been badly wounded. Stuart now leads his corps, which faces Hooker\'s new line.']],
     toys:[['cs_lee','McLaws and Anderson','McLaws\'s and Anderson\'s divisions'],['cs_jack','Jackson\'s corps','Jackson\'s corps'],['cs_stuart','The cavalry','your cavalry']],
     zones:[['salem','To Salem Church',282,222,18,'east along the Plank Road to Salem Church, to meet Sedgwick'],
            ['hooker','At Hooker',172,165,18,'north against Hooker\'s new earthworks'],
            ['south','South to safety',190,330,18,'south, away from both Union armies']],
     ans:{u:['cs_lee','cs_jack'],z:'salem'},
     hint:{u:'Which of these can stop a whole Union corps on a road?',z:'Hooker is not attacking. Which Union army is actually moving?'},
     fbU:{cs_lee:'Right toy. Lee sent McLaws, from this wing. The question is where your infantry goes.',
          cs_jack:'Right toy. Lee in fact sent McLaws, but any of your infantry could make this stand. The question is where.',
          cs_stuart:'Not this toy. Horsemen cannot stop a whole infantry corps on a road.'},
     fbZ:{salem:'Right place. Stop Sedgwick on the road while Hooker sits still, then beat the two halves one at a time.',
          hooker:'Attacking new earthworks with Sedgwick marching into your back is how you get trapped between them.',
          south:'Running now throws away a battle you are winning, and lets Hooker\'s two halves join up.'},
     fail:{salem:{ko:[],fire:[['$','us_sedg','musket'],['us_sedg','$','musket']]},
           hooker:{ko:[],fire:[['$','us_hook','musket'],['us_hook','$','musket']]},
           south:{ko:[],idle:['$']}}}],
  clues:[
    {cat:'m',t:'Stuart\'s news',b:'Stuart\'s horsemen have ridden round to the west. The far end of Hooker\'s line just stops in the forest. It is not tied to any river or hill.'},
    {cat:'e',card:'xicorps1863'},
    {cat:'e',t:'The other end',b:'The eastern end of Hooker\'s line rests on the river, and his earthworks face you all along the front.'},
    {cat:'tr',card:'jackson1863'},
    {cat:'m',t:'Divide again',b:'Keep a small force in front of Hooker to hold his attention. Send a big one round, out of sight, to the end that is tied to nothing.'}],
  deduce:[['His western end is not anchored and faces south.','Hit it from the side.'],
          ['Going round takes a lot of men, out of sight.','Send Jackson\'s corps.'],
          ['Someone must hold Hooker in front.','McLaws and Anderson stay.']],
  scenes:(()=>{
    const S=[], at=(prev,ch)=>Object.assign({},prev,ch);
    let p={cs_jack:[330,250],cs_lee:[320,215],cs_early:[355,230],cs_stuart:[240,270],cs_cmd:[335,265],us_hook:[175,190],us_xi:[80,200],us_sedg:[385,175],us_cmd:[190,170]};
    const add=(s,ch,o)=>{ p=at(p,ch); S.push(Object.assign({s,u:at(p,{})},o)); };
    add(0,{cs_jack:[245,225],cs_lee:[255,205],cs_stuart:[230,265],cs_cmd:[270,240],us_hook:[215,205],us_cmd:[190,175]},
      {a:[['g',330,250,248,226],['g',320,215,258,206],['t',175,190,212,204]],t:'Out of the Wilderness',
       b:'You leave Early with about 10,000 men to hold Fredericksburg and march west with the rest. On 1 May, near Zoan Church, your leading troops meet Hooker\'s army coming out of the forest, and fighting starts just before noon.',
       fire:[['cs_lee','us_hook','musket'],['cs_jack','us_hook','musket'],['us_hook','cs_lee','musket']]});
    add(1,{us_hook:[180,195],cs_jack:[230,222],cs_lee:[240,205]},
      {a:[['t',215,205,182,196]],t:'Hooker pulls back',
       b:'Surprised that you are coming at him, Hooker orders his army back into the Wilderness, to earthworks around Chancellorsville. One of his own generals says later that his commander was a whipped man.'});
    add(1,{cs_jack:[140,320],cs_stuart:[120,300]},
      {a:[['g',230,222,142,318],['g',230,265,122,298]],t:'The flank march',
       b:'Early on 2 May, Jackson sets off with about 28,000 men on a march of about 12 miles along hidden forest roads. You keep about 13,000 to face Hooker\'s 70,000. Union lookouts spot the column. Hooker wonders if you are retreating, or marching round him.',
       fire:[['cs_lee','us_hook','musket']]});
    add(2,{cs_jack:[75,215],cs_stuart:[55,250],us_xi:[100,185,'ko']},
      {a:[['g',140,320,78,218],['g',120,300,58,250]],t:'Out of the woods',
       b:'At about 5:30 in the evening Jackson\'s men burst out of the forest onto the side of Howard\'s XI Corps, which breaks and runs. That night, riding ahead in the dark, Jackson is shot by his own men. His left arm has to be cut off.',
       fire:[['cs_jack','us_xi','clash'],['us_xi','cs_jack','musket'],['cs_lee','us_hook','musket']]});
    add(2,{cs_jack:[165,205],cs_lee:[210,215],cs_cmd:[220,235],cs_stuart:[110,235],us_hook:[190,150],us_cmd:[195,128]},
      {a:[['g',75,215,162,205],['t',180,195,190,154]],t:'Hazel Grove',
       b:'On 3 May Stuart leads Jackson\'s corps. Union troops give up Hazel Grove, and your guns there pound Chancellorsville. A cannonball hits a pillar Hooker is leaning on and knocks him senseless. Soon after 10 o\'clock your two wings meet at the Chancellor house, and Hooker pulls back toward the river.',
       fire:[['cs_jack','us_hook','cannon'],['cs_lee','us_hook','musket'],['us_hook','cs_jack','musket']]});
    add(2,{us_sedg:[305,205],cs_early:[355,255],cs_lee:[280,212]},
      {a:[['t',385,175,308,204],['g',210,215,278,212]],t:'Salem Church',
       b:'That morning Sedgwick storms the heights at Fredericksburg and pushes Early aside. You send McLaws east along the Plank Road. At Salem Church a brigade under Wilcox, with McLaws\'s men coming up, beats back Sedgwick\'s attack in the late afternoon.',
       fire:[['cs_lee','us_sedg','musket'],['us_sedg','cs_lee','musket'],['cs_early','us_sedg','musket']]});
    add(2,{us_sedg:[295,135,'exit'],cs_early:[325,200],cs_lee:[290,185],us_hook:[190,70,'exit'],us_cmd:[200,60,'exit'],cs_jack:[180,180]},
      {t:'Back across the river',
       b:'On 4 May you bring Anderson too, and with Early and McLaws attack Sedgwick late in the day. Before dawn on 5 May he crosses back over the river. On the night of 5 to 6 May, Hooker\'s whole army goes back across as well. The Union has lost about 17,000 men and you about 13,000. On 10 May, Jackson dies.',
       fire:[['cs_early','us_sedg','musket'],['cs_lee','us_sedg','musket']]});
    return S;
  })(),
  video:{id:'3HPwkHZIzQI',t:'Chancellorsville, 1863 - Robert E. Lee\'s Greatest Battle - American Civil War',ch:'HistoryMarche',v:1234102},
  sources:[['American Battlefield Trust: Chancellorsville','https://www.battlefields.org/learn/civil-war/battles/chancellorsville'],
           ['Wikipedia: Battle of Chancellorsville','https://en.wikipedia.org/wiki/Battle_of_Chancellorsville'],
           ['Encyclopedia Virginia: Second Battle of Fredericksburg','https://encyclopediavirginia.org/entries/fredericksburg-second-battle-of/'],
           ['Robert K. Krick, Lee\'s Greatest Victory, American Heritage','https://www.americanheritage.com/lees-greatest-victory?page=5']],
  cards:{cs_jack:'jackson1863',cs_lee:'anv1863',cs_early:'anv1863',cs_stuart:'stuart1863',us_hook:'potomac1863',us_xi:'xicorps1863',us_sedg:'potomac1863'}
});

PGD.mystery(26,{
  war:'First World War',
  general:'Edmund Allenby',
  pitch:'You are <b>Edmund Allenby</b>. Three tired Ottoman armies hold a line across Palestine, and their commander is sure he knows where you will strike. Use that, and finish them in a single blow.',
  H:600,
  terrain(){
    let s=seaBg(600);
    s+=land('M80 0 H400 V600 H60 Q90 450 70 300 Q60 150 80 0 Z','#c8b88a');
    s+=`<path d="M180 190 Q240 212 330 226" fill="none" stroke="#a9a86e" stroke-width="30" stroke-linecap="round" opacity=".55"/>`;
    s+=river('M362 0 Q352 300 370 600',6);
    s+=mtn(118,160,18)+mtn(138,196,20)+mtn(158,238,20)+mtn(178,276,18)+mtn(222,330,18)+mtn(292,330,16)+mtn(232,420,18)+mtn(296,425,16)+mtn(262,520,18)+mtn(200,500,16);
    s+=road('M95 570 L112 110')+road('M120 195 L235 210 L330 225')+road('M255 382 Q300 352 357 375')+road('M235 210 L232 280 L255 382');
    s+=`<path d="M75 450 Q200 438 362 472" fill="none" stroke="#7a3a2a" stroke-width="2.5" stroke-dasharray="6 4"/>`;
    s+=house(100,108)+house(215,135)+house(235,202,'#8a3a2a')+house(322,226)+house(255,382,'#8a3a2a')+house(232,280)+house(270,577)+house(96,560,'#8a3a2a');
    s+=label(30,300,'Mediterranean',10,-90)+label(118,96,'Haifa',8)+label(215,121,'Nazareth',8)+label(240,190,'Afula',8)+label(322,212,'Beisan',8)
      +label(272,238,'Jezreel Valley',9)+label(150,295,'Carmel ridge',8)+label(250,372,'Nablus',8)+label(310,345,'Wadi el Fara',8)+label(232,296,'Jenin',8)
      +label(382,430,'Jordan Valley',9,90)+label(116,560,'Ludd',8)+label(270,594,'Jerusalem',8)+label(130,470,'Ottoman front line',8);
    s+=compass(26,26);
    return s+end(600);
  },
  lead:'September 1918, the last year of the First World War. Your army holds a line across Palestine, from the Mediterranean coast to the Jordan Valley. Facing it are three Ottoman armies under the German general Liman von Sanders: tired, short of food and supplies, and dug in from the sea to beyond the Jordan.',
  sit:'19 September 1918, morning. Your infantry has smashed through the Ottoman line near the coast, and the Eighth Army there is falling apart. Behind the line, past the Carmel ridge, the Ottoman roads and railways all meet in the Jezreel Valley.',
  mett:{
    m:'Destroy the Ottoman armies in Palestine.',
    e:'Three Ottoman armies, about 35,000 men at the front, in trenches from the coast to beyond the Jordan.',
    t:'A flat coastal plain in the west, steep hills in the middle, and the Jordan Valley in the east. Behind the line, the Carmel ridge, with a few passes into the Jezreel Valley.',
    tr:'About 57,000 infantry, 12,000 horsemen and 540 guns, and command of the air.',
    ti:'Hours. If the Ottomans fall back in order, they will build a new line.'},
  ground:[['Key terrain','The Jezreel Valley, where the Ottoman roads and railways meet.',[235,140,35]],
          ['Avenue of approach','The coastal plain: flat, open and good going for horses.',[100,300,30]],
          ['Obstacle','The Carmel ridge, crossed only by a few narrow passes.',[150,175,30]]],
  q:'The line is broken near the coast. Which toy, sent where, traps the Ottoman armies?',
  qs:'The gap is open: who goes where?',
  toys:[['br_cav','Mounted Corps','the Desert Mounted Corps'],['br_inf','The infantry','the infantry'],['br_raf','The air force','your aircraft']],
  zones:[['jezreel','The junctions',235,140,22,'north up the coast, then east through the Carmel passes to the junctions in the Jezreel Valley'],
         ['chase','After the Eighth',150,250,18,'straight after the beaten Eighth Army as it falls back'],
         ['hills','At the Seventh',240,315,18,'east along the front, into the Seventh Army in the hills']],
  ans:{u:'br_cav',z:'jezreel'},
  start:{br_inf:[125,290],br_cav:[100,305],br_dummy:[345,340,'decoy'],br_raf:[200,330],br_arab:[385,140],br_cmd:[180,375],ot_8:[140,272,'ko'],ot_7:[250,290],ot_4:[375,290],ot_cmd:[215,90]},
  fbU:{br_cav:'Right toy. Horsemen are the only troops you have who can get far behind the enemy before he can react.',
       br_inf:'Not this toy. Infantry on foot cannot get far behind the enemy before he gets away.',
       br_raf:'Not this toy. Aircraft can bomb a junction, but they cannot take it and hold it.'},
  fbZ:{jezreel:'Right place. Every Ottoman road and railway west of the Jordan runs through the Jezreel Valley. Hold it, and the armies to the south are cut off.',
       chase:'Chasing them only pushes them back along their own roads, and they keep escaping to build a new line.',
       hills:'The hills are steep and rocky, and the Seventh Army is still dug in there. Horses would be stopped cold.'},
  fail:{
    'br_cav@chase':{u:{ot_7:[290,215]},fire:[],ko:[],idle:['$'],
      b:'The horsemen ride after the broken Eighth Army and round up stragglers. But nobody gets behind the Seventh Army, and it marches away along its roads to fight again.'},
    'br_cav@hills':{fire:[['ot_7','$','rifle'],['$','ot_7','rifle']],ko:[],
      b:'The horsemen struggle up the rocky hills, straight into the Seventh Army\'s trenches. Machine guns stop them, and the gap on the coast is left empty.'},
    'br_inf@jezreel':{u:{ot_7:[290,215]},fire:[],ko:[],idle:['$'],
      b:'The infantry sets off on foot for the far side of the Carmel ridge. Long before it gets there, the Seventh Army has marched away along its roads.'},
    'br_inf@chase':{u:{ot_7:[290,215]},fire:[],ko:[],idle:['$'],
      b:'The infantry presses on behind the broken Eighth Army. It takes ground, but on foot it is too slow to stop the Ottoman armies falling back.'},
    'br_inf@hills':{fire:[['$','ot_7','rifle'],['ot_7','$','rifle']],ko:[],
      b:'The infantry turns east and attacks the Seventh Army\'s trenches in the hills. It is slow, costly work, and nothing pours through the gap on the coast.'},
    'br_raf@jezreel':{u:{ot_7:[290,215]},fire:[['$','ot_7','bomb']],ko:[],
      b:'Your aircraft bomb the junctions again. They do damage, but planes cannot sit on a junction. The Ottoman roads stay open, and the armies get away.'},
    'br_raf@chase':{fire:[['$','ot_7','bomb']],ko:[],
      b:'Your aircraft bomb the fleeing Ottomans. They suffer, but nobody gets behind them, and your cavalry sits unused behind the gap.'},
    'br_raf@hills':{fire:[['$','ot_7','bomb']],ko:[],
      b:'Your aircraft bomb the Seventh Army in its trenches. It is hurt but still there, and nobody gets behind it.'}},
  /* Three decisions (see tools/FORMAT.md). Decision 2 is the puzzle above.
     Every zone is a real move: none sits where one of your toys already stands. Texts stay inside the scenes and sources.
     br_cav is the Desert Mounted Corps; in decision 1 it is still in the Jordan Valley, where it spent the summer. */
  stepsLive:true,
  steps:[
    {start:{br_inf:[115,345],br_cav:[315,350],br_dummy:[345,340],br_raf:[200,370],br_arab:[385,175],br_cmd:[180,375],ot_8:[120,290],ot_7:[250,290],ot_4:[375,290],ot_cmd:[215,90]},
     after:[0,1],
     qs:'Summer ends: where do the horsemen go?',
     sit:'August 1918. Your mounted divisions have spent the hot summer in the Jordan Valley, at the eastern end of your line. Twice this year your raids have crossed the Jordan toward Amman. Now you are planning the big attack.',
     q:'Which toy goes where, to set up the attack?',
     intel:[['The enemy','After your two raids, Liman von Sanders expects the next attack in the Jordan Valley.'],
            ['The coast','A flat, open plain, good going for horses. Behind the Ottoman line there, no reserves stand ready.'],
            ['The middle','Steep, rocky hills with few roads.']],
     toys:[['br_cav','Mounted Corps','the Desert Mounted Corps'],['br_dummy','Dummy camps','the dummy camps'],['br_raf','The air force','your aircraft']],
     zones:[['coast','Behind the coast',80,360,18,'west by night, to the orchards behind the coast'],
            ['amman','Over the Jordan',383,325,16,'east over the Jordan, toward Amman'],
            ['hills','Into the hills',245,338,16,'into the steep hills in the middle of the line']],
     ans:{u:'br_cav',z:'coast'},
     hint:{u:'Which of these can ride far behind the enemy, once a hole is made?',z:'Where is the ground good for horses, and where is the enemy not looking?'},
     fbU:{br_cav:'Right toy. Your horsemen are what can win this, if they can get through a gap. Where they wait is the question.',
          br_dummy:'Not this toy. Dummy camps only fool the enemy where he is already looking. They belong in the Jordan Valley.',
          br_raf:'Not this toy. Aircraft cannot break a line or ride through it. Their job is to keep enemy planes out of the sky.'},
     fbZ:{coast:'Right place. Flat ground for horses, a thin line with no reserves behind it, and the enemy looking the other way.',
          amman:'That is exactly where the enemy expects you after two raids. He is ready for it.',
          hills:'Steep, rocky hills with few roads are the worst place for horses to break through.'},
     fail:{coast:{ko:[],idle:['$']},
           amman:{ko:[],idle:['$']},
           hills:{ko:[],idle:['$']},
           'br_cav@amman':{ko:[],fire:[['$','ot_4','rifle'],['ot_4','$','rifle']],
             b:'A third raid over the Jordan hits the enemy exactly where he is waiting for it. The Fourth Army fights it off.'},
           'br_cav@hills':{ko:[],fire:[['$','ot_7','rifle'],['ot_7','$','rifle']],
             b:'The horsemen gather in the hills facing the Seventh Army. There is no room to ride, and the enemy can see them coming.'}}},
    {after:[2],
     hint:{u:'This job needs speed above everything.',z:'Do not chase the army. Go for the place that every army behind the line depends on.'},
     intel:[['The gap','The Eighth Army\'s line near the coast is broken. No Ottoman reserves stand behind it.'],
            ['Their lifeline','The Ottoman roads and railways all meet in the Jezreel Valley, around the town of Afula.'],
            ['The Carmel ridge','A few narrow passes lead over it from the coastal plain into the valley. They are lightly guarded.']]},
    {from:2, start:{ot_7:[288,232],br_inf:[200,262]}, after:[3,4],
     qs:'They are escaping: who goes where?',
     sit:'21 September. Your cavalry holds the Jezreel Valley from Afula to Beisan, so nobody gets out to the north. Now the Seventh Army has left Nablus and is heading east down the narrow Wadi el Fara road, to cross the Jordan and escape.',
     q:'Which toy goes where, to stop the Seventh Army?',
     intel:[['The column','Thousands of men, guns and wagons, packed nose to tail on a road through a narrow valley.'],
            ['Your troops','The cavalry is the lid on the trap, from Afula to Beisan. The infantry is still fighting its way into Nablus, hours behind the column.'],
            ['The sky','Your aircraft rule it. Enemy planes have hardly flown since the battle began.']],
     toys:[['br_raf','The air force','your aircraft'],['br_cav','Mounted Corps','the Desert Mounted Corps'],['br_inf','The infantry','the infantry']],
     zones:[['fara','Wadi el Fara',312,240,18,'to the Wadi el Fara road, where the column is packed tightest'],
            ['nablus','Nablus',255,262,16,'to Nablus, the town the army has just left'],
            ['deraa','To Deraa',380,190,16,'east over the Jordan, to the railway at Deraa']],
     ans:{u:'br_raf',z:'fara'},
     hint:{u:'What can reach a column miles away within the hour?',z:'Strike where the column cannot spread out or turn round.'},
     fbU:{br_raf:'Right toy. Only aircraft can reach the column in time.',
          br_cav:'Not this toy. The cavalry is the lid on the trap. Pull it south, and the road north is open again.',
          br_inf:'Not this toy. The infantry is on foot and hours behind. The column would be over the river first.'},
     fbZ:{fara:'Right place. In a narrow valley the column cannot spread out or turn round. Block the road there and it is stuck.',
          nablus:'The army has already left Nablus. Only its rear guard is still there.',
          deraa:'The Arab Northern Army is already cutting the railway at Deraa. The Seventh Army is escaping somewhere else.'},
     fail:{fara:{ko:[],idle:['$']},
           nablus:{ko:[],idle:['$']},
           deraa:{ko:[],idle:['$']},
           'br_raf@nablus':{ko:[],fire:[['$','ot_7','bomb']],
             b:'Your aircraft bomb the town and the roads around it. The rear guard suffers, but the column in the valley keeps rolling toward the Jordan.'},
           'br_raf@deraa':{ko:[],idle:['$'],u:{ot_7:[345,250]},
             b:'Your aircraft fly east to Deraa, where the Arabs are already at work. Meanwhile the column in the Wadi el Fara reaches the Jordan crossings.'},
           'br_cav@fara':{ko:[],fire:[['$','ot_7','rifle'],['ot_7','$','rifle']],
             b:'The horsemen leave the valley and ride south over rough hills. By the time they reach the road, much of the column has slipped past, and the way north is open behind them.'},
           'br_inf@fara':{ko:[],u:{ot_7:[345,250]},idle:['$'],
             b:'The infantry sets off after the column on foot. It is far too slow, and the Seventh Army reaches the Jordan crossings first.'}}}],
  clues:[
    {cat:'m',t:'The passes',b:'Two narrow passes cross the Carmel ridge from the coastal plain into the Jezreel Valley. Scouts say they are lightly guarded.'},
    {cat:'e',card:'yildirim1918'},
    {cat:'e',t:'Their lifeline',b:'Every Ottoman army west of the Jordan is supplied along roads and railways that meet around Afula, in the Jezreel Valley.'},
    {cat:'tr',card:'dmc1918'},
    {cat:'m',t:'Go deep',b:'Do not chase the beaten army. Get in behind it, at the place where its roads all meet, and it has nowhere left to go.'}],
  deduce:[['The gap near the coast is open.','Pour through it fast.'],
          ['Only horsemen are fast enough to get far behind the line.','Send the Desert Mounted Corps.'],
          ['All the Ottoman roads meet in the Jezreel Valley.','Ride for Afula.']],
  scenes:(()=>{
    const S=[], at=(prev,ch)=>Object.assign({},prev,ch);
    let p={br_inf:[115,345],br_cav:[315,350],br_dummy:[345,340],br_raf:[200,370],br_arab:[385,175],br_cmd:[180,375],ot_8:[120,290],ot_7:[250,290],ot_4:[375,290],ot_cmd:[215,90]};
    const add=(s,ch,o)=>{ p=at(p,ch); S.push(Object.assign({s,u:at(p,{})},o)); };
    add(0,{br_cav:[95,368,'hide'],br_dummy:[345,340,'decoy'],br_raf:[200,330]},
      {a:[['g',315,350,200,365,98,366]],t:'Look one way',
       b:'In August your mounted divisions leave the Jordan Valley in night marches, each stage starting about 8 in the evening and ending before dawn, and camp in orchards near the coast. In the valley they leave 15,000 canvas horses stuffed with straw. Mules drag branches to raise dust, and 142 campfires are lit every night. Your aircraft keep German planes from taking a close look.'});
    add(1,{br_arab:[385,140],br_inf:[125,290],br_cav:[100,305],ot_8:[140,272,'ko']},
      {a:[['g',115,345,124,294],['g',95,368,100,308]],t:'The line breaks',
       b:'From 16 September the Arab Northern Army cuts the railways around Deraa. At 1 a.m. on 19 September a big bomber hits the telephone exchange at Afula, cutting Liman von Sanders off from his armies, and other aircraft bomb the Seventh Army\'s headquarters at Nablus. At 4:30 a.m. 385 guns open fire near the coast. Twenty minutes later your infantry attacks, and within hours the Eighth Army\'s line is broken.',
       fire:[['br_raf','ot_7','bomb'],['br_inf','ot_8','cannon'],['br_inf','ot_8','rifle'],['ot_8','br_inf','rifle']]});
    add(1,{br_cav:[235,140],br_inf:[135,262],ot_cmd:[245,40,'exit']},
      {a:[['g',100,305,112,180,235,142],['t',215,90,245,42]],t:'Through the passes',
       b:'Within hours the Desert Mounted Corps is riding north up the coast. That night one division goes through the Musmus Pass, and at about 8 a.m. on 20 September its lancers ride into Afula. By evening they hold Beisan too: 70 miles in 34 hours. Another division rides into Nazareth, where Liman von Sanders has his headquarters, but he gets away.'});
    add(2,{br_raf:[300,228],ot_7:[300,238,'ko'],br_inf:[245,262]},
      {a:[['g',200,330,298,230]],t:'The Wadi el Fara',
       b:'Your aircraft find the Seventh Army\'s column in the Wadi el Fara and bomb and machine-gun it, wave after wave. The attack had been planned to last five hours. The Seventh Army is routed in about 60 minutes. The wreckage stretches for over 6 miles: 87 guns, 55 lorries and 837 wagons are found destroyed or left behind.',
       fire:[['br_raf','ot_7','bomb']]});
    add(2,{ot_4:[388,60,'exit'],br_arab:[372,105],br_cav:[300,95]},
      {a:[['t',375,290,388,64],['g',235,140,298,98]],t:'On to Damascus',
       b:'From 22 September the Fourth Army falls back from Amman toward Deraa and Damascus, bombed from the air and attacked by Arab forces. The Arabs take Deraa, and on 1 October Australian horsemen ride into Damascus. About 75,000 Ottoman soldiers surrender. Your army has lost about 1,164 men killed or missing.',
       fire:[['br_arab','ot_4','rifle'],['br_raf','ot_4','bomb']]});
    return S;
  })(),
  video:{id:'xQRsLjjEQl4',t:'Allied Breakthroughs In Palestine And Macedonia I THE GREAT WAR Week 217',ch:'The Great War',v:254739},
  sources:[['Wikipedia: Battle of Megiddo (1918)','https://en.wikipedia.org/wiki/Battle_of_Megiddo_(1918)'],
           ['Wikipedia: Capture of Afulah and Beisan','https://en.wikipedia.org/wiki/Capture_of_Afulah_and_Beisan'],
           ['Wikipedia: Occupation of the Jordan Valley','https://en.wikipedia.org/wiki/Occupation_of_the_Jordan_Valley'],
           ['Wikipedia: Battle of Nablus (1918)','https://en.wikipedia.org/wiki/Battle_of_Nablus_(1918)'],
           ['National Army Museum: Battle of Megiddo','https://www.nam.ac.uk/explore/battle-megiddo']],
  cards:{br_inf:'xxi1918',br_cav:'dmc1918',br_dummy:'dummy1918',br_raf:'raf1918',br_arab:'arab1918',ot_8:'yildirim1918',ot_7:'yildirim1918',ot_4:'yildirim1918'}
});

PGD.mystery(30,{
  war:'Gulf War',
  general:'Norman Schwarzkopf',
  pitch:'You are <b>Norman Schwarzkopf</b>. A huge Iraqi army has dug in to hold Kuwait, and it has built its defences for the attack it expects. Plan the war on the ground and win it fast, with as few losses as you can.',
  H:600,
  terrain(){
    let s=felt('#d6c08a',600);
    s+=sea('M300 600 V375 Q330 330 360 345 Q380 300 400 300 V600 Z');
    s+=river('M0 105 Q150 135 300 187 Q330 202 352 240',7);
    s+=road('M0 128 Q150 152 292 204');
    s+=`<path d="M0 390 L250 375 L300 375" fill="none" stroke="#7a5a3a" stroke-width="2" stroke-dasharray="6 4"/><path d="M200 375 L230 240 L300 300" fill="none" stroke="#7a5a3a" stroke-width="2" stroke-dasharray="6 4"/>`;
    s+=`<path d="M210 375 Q260 369 300 375" fill="none" stroke="#5a3a20" stroke-width="5" opacity=".35"/>`;
    s+=house(285,322)+house(296,330,'#8a3a2a')+house(300,196)+house(306,204,'#8a3a2a');
    s+=label(262,300,'Kuwait',10)+label(284,346,'Kuwait City',8)+label(120,300,'Iraq',12)+label(150,470,'Saudi Arabia',12)+label(355,470,'Persian Gulf',9)
      +label(252,405,'Border defences',8)+label(300,182,'Basra',8)+label(80,104,'Euphrates River',8)+label(150,172,'Highway 8',8);
    s+=compass(26,580);
    return s+end(600);
  },
  lead:'August 1990. Iraq has invaded and taken Kuwait. A coalition led by the United States and backed by the United Nations has gathered a huge force in Saudi Arabia. This battle looks only at the military plan for the war, not its wider politics.',
  sit:'Autumn 1990. At first you had only one army corps to attack with, and your own analysts said it could only win after bombing had destroyed half the Iraqi army. Now a second corps is coming, and you can plan something bigger.',
  mett:{
    m:'Free Kuwait and break the Iraqi army\'s ability to fight, with as few losses as possible.',
    e:'A large Iraqi army dug in along Kuwait\'s southern border and coast, with the Republican Guard, its best tank divisions, waiting in southern Iraq.',
    t:'Flat, open desert. Kuwait\'s coast invites a landing from the sea. West of Kuwait the Iraqi border is barely defended.',
    tr:'Over 600,000 troops from more than 30 countries, overwhelming air power, and a force of Marines on ships.',
    ti:'An air campaign comes first. The ground attack follows.'},
  ground:[['Key terrain','The open desert west of Kuwait, past the end of the Iraqi defences.',[80,280,40]],
          ['Obstacle','Minefields, trenches and sand walls along the Kuwait border.',[255,255,30]],
          ['Avenue of approach','The coast, where a landing from the sea would come.',[330,250,30]]],
  q:'Iraq\'s defences face south and east. Which toy, sent where, makes your main attack?',
  qs:'Planning the attack: who goes where?',
  toys:[['co_vii','VII Corps','VII Corps and its tanks'],['co_marines','Marines and Arabs','the Marines and Arab forces'],['co_amph','Amphibious force','the amphibious force']],
  zones:[['west','Far to the west',70,300,22,'far out to the west, into the empty desert past the end of the Iraqi line'],
         ['border','Into Kuwait',250,272,16,'straight north into the minefields and trenches on the Kuwait border'],
         ['coast','The beaches',315,240,16,'onto the beaches of the Kuwait coast']],
  ans:{u:'co_vii',z:'west'},
  start:{co_xviii:[215,322],co_vii:[245,318],co_marines:[278,302],co_amph:[355,322],co_air:[180,370],co_cmd:[150,375],iq_front:[250,240],iq_coast:[320,215],iq_rg:[240,140],iq_cmd:[300,110]},
  fbU:{co_vii:'Right toy. VII Corps is your heavy fist, with about 1,500 tanks. The main blow has to come from it.',
       co_marines:'Not this toy. The Marines and Arab forces are what keeps Iraqi eyes on Kuwait. Their job is to attack where the enemy expects it.',
       co_amph:'Not this toy. The ships are worth most as a threat. While they sit offshore, Iraqi divisions have to stay and watch the beaches.'},
  fbZ:{west:'Right place. The Iraqi defences face south and east. Out west the desert is open and barely held, and nobody is looking.',
       border:'Straight into minefields, trenches and sand walls is where the enemy is strongest and most ready. The losses would be heavy.',
       coast:'The coast is mined and defended. A landing there is exactly what Iraq is waiting for.'},
  fail:{
    'co_vii@border':{fire:[['iq_front','$','tank'],['$','iq_front','tank']],ko:[],
      b:'VII Corps drives straight into the minefields and trenches. It is the attack Iraq built its defences for, and the losses are heavy.'},
    'co_vii@coast':{fire:[['iq_coast','$','tank'],['$','iq_coast','tank']],ko:[],
      b:'The tanks grind up the coast, straight through the thickest Iraqi defences, which face exactly this way. The losses are heavy.'},
    'co_marines@west':{u:{iq_rg:[190,200]},fire:[],ko:[],idle:['$'],
      b:'The Marines head out west. With nobody attacking into Kuwait, Iraq is free to turn its reserves toward the desert.'},
    'co_marines@border':{u:{iq_rg:[245,185]},fire:[['$','iq_front','rifle'],['iq_front','$','rifle']],ko:[],
      b:'The Marines attack into Kuwait. But with no big blow coming from anywhere else, Iraq can meet them head on with its reserves.'},
    'co_marines@coast':{fire:[['iq_coast','$','rifle'],['$','iq_coast','rifle']],ko:[],
      b:'The Marines go straight at the coastal defences, which face this way and are waiting. The losses are heavy.'},
    'co_amph@west':{u:{iq_coast:[290,240]},fire:[],ko:[],idle:['$'],
      b:'Ships cannot sail into the desert. With no threat from the sea, the Iraqi divisions on the coast are free to move.'},
    'co_amph@border':{u:{iq_coast:[290,240]},fire:[],ko:[],idle:['$'],
      b:'Ships cannot reach the land border. With no threat from the sea, the Iraqi divisions on the coast are free to move.'},
    'co_amph@coast':{fire:[['iq_coast','$','cannon'],['$','iq_coast','cannon']],ko:[],
      b:'The Marines storm the mined beaches. The landing Iraq has prepared for costs many lives.'}},
  /* Three decisions (see tools/FORMAT.md). Decision 1 is the puzzle above.
     Every zone is a real move: none sits where one of your toys already stands. Texts stay inside the scenes and sources. */
  stepsLive:true,
  steps:[
    {after:[0,1],
     hint:{u:'Which of these packs the biggest punch, and can move a long way?',z:'Which way is every Iraqi trench and gun facing? Go where they are not looking.'},
     intel:[['Iraqi defences','Minefields, trenches and sand walls along the Kuwait border, facing south, and more along the coast, facing the sea.'],
            ['The west','Flat, open desert, with hardly any Iraqi troops in it.'],
            ['Your forces','VII Corps has the most tanks. The Marines are ready, some on land and some on ships.']]},
    {from:1, after:[2,3],
     qs:'The ground war starts: who goes where?',
     sit:'24 February 1991, 4 a.m. After more than five weeks of bombing, the ground war begins. The Marines and Arab forces are breaking into Kuwait, and the ships offshore still look ready to land. Far out west, your forces wait past the end of the Iraqi line.',
     q:'Which toy goes where, to shut the Iraqi army\'s way home?',
     intel:[['The way home','Highway 8 runs beside the Euphrates River, from Basra to Baghdad. It is the road the Iraqi army would use to get away.'],
            ['XVIII Airborne Corps','Helicopter troops and light, fast forces, at the far western end of your line.'],
            ['Republican Guard','Iraq\'s best tank divisions, waiting north of Kuwait.']],
     toys:[['co_xviii','XVIII Airborne','XVIII Airborne Corps'],['co_marines','Marines and Arabs','the Marines and Arab forces'],['co_amph','Amphibious force','the amphibious force']],
     zones:[['euphrates','The Euphrates',120,92,18,'deep into Iraq, to the highway along the Euphrates'],
            ['guard','At the Guard',225,165,16,'straight at the Republican Guard\'s tank divisions'],
            ['kcity','Kuwait City',282,212,14,'to Kuwait City']],
     ans:{u:'co_xviii',z:'euphrates'},
     hint:{u:'Who can get far behind the enemy in a single day?',z:'Do not hit their strongest troops. Cut the road they would use to get away.'},
     fbU:{co_xviii:'Right toy. Helicopters can carry troops far behind the enemy in hours.',
          co_marines:'Not this toy. The Marines are fighting their way into Kuwait, far to the east. They cannot be in two places.',
          co_amph:'Not this toy. Ships cannot get anywhere near the Euphrates.'},
     fbZ:{euphrates:'Right place. Cut the highway, and the Iraqi army has no road home.',
          guard:'Light helicopter troops sent straight at tank divisions would be torn apart.',
          kcity:'Kuwait City is already the target of the attack from the south. Nobody would be guarding the back door.'},
     fail:{euphrates:{ko:[],idle:['$']},
           guard:{ko:[],idle:['$']},
           kcity:{ko:[],idle:['$']},
           'co_xviii@guard':{ko:[],fire:[['iq_rg','$','tank'],['$','iq_rg','rifle']],
             b:'The helicopter troops land in front of the Republican Guard\'s tanks. Light troops cannot stand up to tanks in open desert.'},
           'co_xviii@kcity':{ko:[],idle:['$'],
             b:'XVIII Airborne Corps flies to Kuwait City, which is already under attack. Nobody closes the road home, and the Iraqi army can still get away.'},
           'co_marines@euphrates':{ko:[],idle:['$'],
             b:'The Marines turn away from Kuwait for a march of hundreds of miles. They never get there in time, and the attack into Kuwait stalls without them.'},
           'co_marines@guard':{ko:[],fire:[['iq_rg','$','tank'],['$','iq_rg','rifle']],
             b:'The Marines march north at the Republican Guard and meet its tanks in the open. Nobody closes the road home.'}}},
    {from:3, after:[4,5],
     qs:'The Guard is still there: who goes where?',
     sit:'26 February. VII Corps has broken through at the western end of the Iraqi line and is deep inside Iraq. The highway along the Euphrates is cut. The Republican Guard, Iraq\'s best tank divisions, still stands to the east, north of Kuwait.',
     q:'Which toy goes where, to finish the Iraqi army?',
     intel:[['Republican Guard','Iraq\'s best tank divisions. The bombing has hurt them less than the rest of the Iraqi army.'],
            ['VII Corps','About 1,500 tanks, deep inside Iraq.'],
            ['Kuwait City','The Marines and Arab forces are closing in on it from the south.']],
     toys:[['co_vii','VII Corps','VII Corps and its tanks'],['co_air','Air forces','your air forces'],['co_marines','Marines and Arabs','the Marines and Arab forces']],
     zones:[['guard','East at the Guard',212,165,16,'east, into the side of the Republican Guard'],
            ['baghdad','North to Baghdad',150,45,16,'north up the road toward Baghdad'],
            ['kcity','Kuwait City',290,212,14,'south-east, to Kuwait City']],
     ans:{u:'co_vii',z:'guard'},
     hint:{u:'Which of these can beat the best tank divisions Iraq has?',z:'Which enemy force can still fight, and is about to get away?'},
     fbU:{co_vii:'Right toy. Only your heavy tanks can break the best divisions Iraq has.',
          co_air:'Not this toy. The bombing has hurt the Guard less than the rest of the Iraqi army. Breaking it takes tanks.',
          co_marines:'Not this toy. The Marines are fighting for Kuwait City and its airport, far from the Guard.'},
     fbZ:{guard:'Right place. The Guard is Iraq\'s best force and the heart of its army. Hit it from the side before it gets away.',
          baghdad:'Your orders are to free Kuwait and break the army that took it. Baghdad is far beyond that.',
          kcity:'The Marines and Arab forces are already closing in on the city. Your tanks are needed against the Guard.'},
     fail:{guard:{ko:[],fire:[['$','iq_rg','tank'],['iq_rg','$','tank']]},
           baghdad:{ko:[],idle:['$']},
           kcity:{ko:[],idle:['$']},
           'co_air@guard':{ko:[],fire:[['$','iq_rg','bomb']],
             b:'Your aircraft bomb the Guard again. It is hurt, but its tanks keep moving, and some of them get away north.'},
           'co_marines@guard':{ko:[],fire:[['$','iq_rg','rifle'],['iq_rg','$','tank']],
             b:'The Marines turn away from Kuwait City and march north into the Guard\'s tanks. They are too far away and too lightly armed for this fight.'},
           'co_vii@kcity':{ko:[],fire:[['$','iq_front','tank'],['iq_front','$','tank']],
             b:'VII Corps turns toward Kuwait City, where the Marines and Arab forces are already closing in. Behind it, the Republican Guard slips away.'},
           'co_marines@baghdad':{ko:[],idle:['$'],
             b:'The Marines leave Kuwait for a march toward Baghdad, hundreds of miles away. The fight for Kuwait City stalls without them.'}}}],
  clues:[
    {cat:'m',t:'The empty desert',b:'West of Kuwait the Iraqi defences just stop. Beyond them is flat, open desert, barely watched or held.'},
    {cat:'e',card:'iqfront1991'},
    {cat:'e',t:'Which way they face',b:'Iraqi minefields, trenches and guns face south along the Kuwait border and east toward the sea. That is where they expect you.'},
    {cat:'tr',card:'viicorps1991'},
    {cat:'m',t:'Hook round',b:'Let the attacks Iraq expects hold its attention. Send your heaviest force wide around the end of its line, where nobody is looking.'}],
  deduce:[['Iraq\'s defences face south and east.','Do not attack where they face.'],
          ['The west is open and empty.','Go round that way.'],
          ['The main blow needs the most tanks.','Send VII Corps.']],
  scenes:(()=>{
    const S=[], at=(prev,ch)=>Object.assign({},prev,ch);
    let p={co_xviii:[215,322],co_vii:[245,318],co_marines:[278,302],co_amph:[355,322],co_air:[180,370],co_cmd:[150,375],iq_front:[250,240],iq_coast:[320,215],iq_rg:[240,140],iq_cmd:[300,110]};
    const add=(s,ch,o)=>{ p=at(p,ch); S.push(Object.assign({s,u:at(p,{})},o)); };
    add(0,{co_air:[215,215]},
      {a:[['g',180,370,212,218]],t:'The air war',
       b:'On 17 January 1991 the air campaign begins. For more than a month, coalition aircraft bomb Iraq\'s air force, its command centres and its army. Iraq\'s ability to see what your forces are doing is largely knocked out.',
       fire:[['co_air','iq_front','bomb'],['co_air','iq_rg','bomb'],['co_air','iq_cmd','bomb']]});
    add(0,{co_xviii:[45,305],co_vii:[118,305]},
      {a:[['g',215,322,130,330,48,306],['g',245,318,180,330,120,306]],t:'Going west',
       b:'With Iraq blinded, two whole army corps move west across the desert, with all their fuel and supplies. The 101st Airborne Division alone moves about 300 miles. At sea, thousands of Marines on ships pose as a landing force, and leaflets warn Iraqi troops that the Marines are coming.'});
    add(1,{co_marines:[262,258]},
      {a:[['g',278,302,263,262]],t:'Into Kuwait',
       b:'At 4 a.m. on 24 February the Marines cross into Kuwait, through barbed wire, minefields and trenches. They meet little resistance, mostly soldiers who want to surrender. Offshore, the battleships Missouri and Wisconsin shell Failaka Island, to keep Iraq expecting a landing.',
       fire:[['co_marines','iq_front','rifle'],['iq_front','co_marines','rifle'],['co_amph','iq_coast','cannon']]});
    add(1,{co_xviii:[112,95],co_vii:[150,228]},
      {a:[['g',45,305,70,200,110,98],['g',118,305,148,232]],t:'The back door',
       b:'The 101st Airborne flies the biggest helicopter assault ever made in a single day and sets up a base deep inside Iraq. The next day its 3rd Brigade lands by the Euphrates and cuts Highway 8, the road from Basra to Baghdad. Meanwhile VII Corps breaks through at the western end of the Iraqi line and drives north, and the Marines push on into Kuwait.',
       fire:[['co_marines','iq_front','rifle'],['iq_front','co_marines','rifle']]});
    add(2,{co_vii:[218,160],iq_rg:[240,143,'ko']},
      {a:[['g',150,228,214,164]],t:'The Guard',
       b:'VII Corps swings east into the side of the Republican Guard. Battles at 73 Easting, Norfolk and Medina Ridge are among the biggest tank battles in American history. At Medina Ridge on 27 February, American tanks destroy about 60 Iraqi tanks in 45 minutes.',
       fire:[['co_vii','iq_rg','tank'],['iq_rg','co_vii','tank'],['co_air','iq_rg','bomb'],['co_marines','iq_front','rifle']]});
    add(2,{co_marines:[282,232],iq_front:[252,240,'ko'],iq_coast:[320,215,'ko']},
      {a:[['g',262,258,280,236]],t:'100 hours',
       b:'On 27 February Saddam Hussein orders a retreat. Marines take Kuwait\'s airport, and Kuwaiti forces free Kuwait City. At 8 a.m. on 28 February a ceasefire begins, about 100 hours after the ground war started. VII Corps alone has taken 22,000 prisoners. Some Republican Guard units do escape north, and people still argue about stopping when you did.',
       fire:[['co_marines','iq_front','rifle'],['co_marines','iq_coast','rifle'],['co_air','iq_coast','bomb']]});
    return S;
  })(),
  video:{id:'jS-g2JjQSJ4',t:'Desert Storm: The Gulf War 1990-1991 (Documentary)',ch:'Real Time History',v:7640624},
  sources:[['Air and Space Forces Magazine: The Strategy of Desert Storm','https://www.airandspaceforces.com/article/0106storm/'],
           ['U.S. Army: Veterans remember Gulf War 25 years later','https://www.army.mil/article/154353/veterans_remember_gulf_war_25_years_later'],
           ['Stars and Stripes: Left hook deception hastened Gulf War\'s end','https://www.stripes.com/special-reports/the-gulf-war-25-year-anniversary/left-hook-deception-hastened-gulf-war-s-end-1.388681'],
           ['Wikipedia: Gulf War','https://en.wikipedia.org/wiki/Gulf_War'],
           ['Wikipedia: Liberation of Kuwait campaign','https://en.wikipedia.org/wiki/Liberation_of_Kuwait_campaign']],
  cards:{co_xviii:'xviii1991',co_vii:'viicorps1991',co_marines:'marines1991',co_amph:'amph1991',co_air:'air1991',iq_front:'iqfront1991',iq_coast:'iqfront1991',iq_rg:'rg1991'}
});
