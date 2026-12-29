const slider=(id,label,value=0,min=-1)=>({id,label,min,max:1,step:.01,default:value})
export const hairGroups=[{label:'Hair',controls:[
  {id:'hairStyle',label:'Hairstyle',default:'none',options:[
    ['none','Bald'],['buzz','Buzz cut'],['short','Short'],['medium','Medium'],['long','Long'],
    ['part','Side part'],['slick','Slicked back'],['curly','Curly'],['messy','Messy'],
    ['bob','Bob'],['ponytail','Ponytail'],['bun','Bun'],['braids','Twin braids'],
    ['receding','Receding'],['crown','Bald crown']
  ]},
  {id:'hairColor',label:'Hair color',color:true,default:'#502b20'},
  slider('hairLength','Length'),slider('hairVolume','Volume'),slider('hairLine','Hairline'),
  slider('hairFringe','Fringe length'),slider('hairTemples','Temple coverage'),slider('hairCrown','Crown height'),
  slider('hairPart','Part position'),slider('hairCurl','Curl',.12,0),
  slider('hairGray','Extra gray',0,0),slider('hairTexture','Clay texture',.55,0),
  slider('hairRoughness','Roughness',.62,0)
]}]
