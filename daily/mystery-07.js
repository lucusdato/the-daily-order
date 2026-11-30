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
