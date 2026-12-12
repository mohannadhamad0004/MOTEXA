import { driveMarker } from "./data/driveMarker";

export type DriveMapCommand = {
  id: number;
  action: "fit" | "recenter" | "zoom-in" | "zoom-out";
};

export type GeoPoint = {
  latitude: number;
  longitude: number;
};

export type DirectoryPin = {
  id: string;
  point: GeoPoint;
  name: string;
  rating?: number | null;
};

export type MapViewportInsets = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

export type MapDirectory = {
  pins: DirectoryPin[];
  selectedId?: string;
  reduced: boolean;
  language: "ar" | "en";
  viewportInsets?: MapViewportInsets;
  light?: boolean;
};

export type MapProps = {
  destination: GeoPoint;
  position?: GeoPoint | null;
  route?: number[][];
  trail?: number[][];
  onPick?: (p: GeoPoint) => void;
  directory?: MapDirectory & {
    vehicleMarker?: boolean;
  };
  drive?: {
    language: MapDirectory["language"];
    light: boolean;
    reduced: boolean;
    covered?: number;
    command?: DriveMapCommand;
  };
  onSelect?: (id: string) => void;
  onError?: () => void;
  onReady?: () => void;
  height?: number;
  title?: string;
  heading?: number;
  animatePosition?: boolean;
};

export function mapPayload({
  destination,
  position,
  route,
  trail,
  directory,
  drive,
  heading,
  animatePosition,
}: MapProps) {
  return {
    destination,
    position,
    route,
    trail,
    directory,
    drive,
    heading,
    animatePosition,
  };
}

export const mapHtml = `
<!doctype html>
<html>
<head>

<meta name="viewport"
content="width=device-width,initial-scale=1,maximum-scale=1">

<link rel="stylesheet"
href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">

<link rel="stylesheet"
href="https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.css">

<style>

html,body,#map{
  height:100%;
  margin:0;
  background:#211A16;
}

.light,.light #map{
  background:#F0EDE5;
}

.basemap-transition{
  position:absolute;
  inset:0;
  width:100%;
  height:100%;
  object-fit:fill;
  pointer-events:none;
  z-index:390;
  transition:opacity 250ms ease-out;
}

.leaflet-control-attribution{
  font-size:9px;
  padding:1px 5px;
  border-radius:5px;
  margin:0 5px 3px 0!important;
  background:#2119129E!important;
  color:#FFF1DC!important;
}

.leaflet-control-attribution a{
  color:#F3D1A9!important;
}

.light .leaflet-control-attribution{
  background:#FAF3E89E!important;
  color:#4B3223!important;
}

.light .leaflet-control-attribution a{
  color:#4B3223!important;
}

.pin,.you{
  border:3px solid #fff1de;
  border-radius:50%;
  box-shadow:0 0 0 7px #dca57030;
}

.pin{
  background:#98734F;
  border-color:#FFF9EF;
  box-shadow:
    0 0 0 7px #98734F33,
    0 3px 9px #211A1644;
}

.you{
  background:#396e9c;
}

.drive .leaflet-bottom,
.directory .leaflet-bottom{
  bottom:var(--map-credit-bottom,0px);
}

.drive .leaflet-control-zoom,
.directory .leaflet-control-zoom{
  display:none;
}

/* AUTOMOTIVE VEHICLE MARKER */

.drive-car{
  display:grid;
  place-items:center;
}

.drive-car img{
  width:36px;
  height:64px;
  object-fit:contain;
  filter:drop-shadow(0 5px 4px #160C0770);
  pointer-events:none;
  transition:transform 160ms linear;
}

.drive-car::after{
  content:'';
  position:absolute;
  width:32px;
  height:32px;
  border-radius:50%;
  background:#B9957026;
  box-shadow:0 0 0 6px #B9957014;
  z-index:-1;
  pointer-events:none;
}

.directory .drive-car::before{
  content:'';
  position:absolute;
  inset:-9px;
  border-radius:50%;
  border:1px solid #C89B6A9E;
  animation:radar 2.8s ease-out infinite;
  pointer-events:none;
}

.quiet .drive-car::before{
  animation:none;
}

.quiet .drive-car img{
  transition:none;
}

@keyframes radar{
  from{
    transform:scale(.65);
    opacity:.7;
  }
  to{
    transform:scale(1.55);
    opacity:0;
  }
}

.you span{
  display:block;
  width:10px;
  height:10px;
  background:#fff4e7;
  clip-path:polygon(
    50% 0,
    100% 100%,
    50% 72%,
    0 100%
  );
}

#notice{
  position:absolute;
  inset:39% 10% auto;
  z-index:900;
  color:#f4dec8;
  font:14px sans-serif;
  text-align:center;
  pointer-events:none;
}

.light #notice{
  color:#62452F;
}

.directory .leaflet-tile-pane{
  filter:sepia(.16) saturate(.75);
}

.directory .you{
  width:9px!important;
  height:9px!important;
  transform-origin:center;
  background:#FAE9D7;
  border:1px solid #2A1B12;
  box-shadow:0 0 0 5px #FAE9D727;
  animation:pulse 2.1s infinite;
}

/* PREMIUM WORKSHOP PINS */

.garage-marker{
  display:grid;
  place-items:center;
}

.garage-marker span{
  position:relative;
  padding:7px 10px;
  background:#2A1B12;
  color:#FAE9D7;
  border-radius:16px;
  border:1px solid #B9957040;
  font:700 13px sans-serif;
  white-space:nowrap;
  box-shadow:0 3px 8px #211A1638;
  font-variant-numeric:tabular-nums;
  animation:pin-in 220ms ease-out both;
  transition:
    scale 220ms ease-out,
    background-color 200ms ease-out;
}

.light .garage-marker:not(.is-selected) span{
  background:#FBF4EA;
  color:#2A1B12;
}

.garage-marker.is-selected span{
  background:#D8B68D;
  color:#2A1B12;
  border-color:#553B27;
  box-shadow:0 4px 12px #211A1660,0 0 0 2px #FAE7CD88;
  scale:1.12;
}

.garage-marker.is-selected span::after{
  content:'';
  position:absolute;
  top:100%;
  left:50%;
  margin-left:-4px;
  border:4px solid transparent;
  border-top-color:#D8B68D;
}

.quiet .garage-marker span{
  transition:none;
}

.quiet .garage-marker span,
.quiet .you{
  animation:none;
}

@keyframes pin-in{
  from{
    opacity:0;
    transform:translateY(5px);
  }
  to{
    opacity:1;
    transform:none;
  }
}

@keyframes pulse{
  50%{
    box-shadow:0 0 0 8px #FAE9D71C;
  }
}

@media(prefers-reduced-motion:reduce){

  .drive-car img{
    transition:none;
  }

  .garage-marker span,
  .directory .you,
  .directory .drive-car::before{
    animation:none;
  }

}

</style>

</head>

<body>

<div id="map"></div>
<div id="notice"></div>

<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>

<script src="https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.js"></script>

<script src="https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.1.2/leaflet-maplibre-gl.js"></script>

<script>

function send(d){

  if(window.ReactNativeWebView){

    window.ReactNativeWebView.postMessage(
      JSON.stringify(d)
    );

  }else{

    window.parent.postMessage(d,'*');

  }

}

const notice=document.getElementById('notice');

notice.textContent='Loading map…';

window.applyMotexaMap=function initialize(initial){

  if(
    !initial?.destination||
    !Number.isFinite(initial.destination.latitude)||
    !Number.isFinite(initial.destination.longitude)
  )return;

  try{

    const center=[
      initial.destination.latitude,
      initial.destination.longitude
    ];

    const map=L.map('map',{
      zoomControl:true,
      scrollWheelZoom:false,
      minZoom:1,
      maxZoom:19
    }).setView(
      center,
      initial.directory?.viewportInsets&&
      !initial.directory.reduced?12:14
    );

    map.attributionControl.setPrefix(false);

    let light=!!(initial.directory||initial.drive)?.light;

    let language=
      (initial.directory||initial.drive)?.language||'en';

    let safeInsets=null;
    let previousInsets='';

    const styleUrl=()=>
      'https://tiles.openfreemap.org/styles/'+
      (light?'positron':'dark');

    const base=L.maplibreGL({

      style:styleUrl(),

      canvasContextAttributes:{
        preserveDrawingBuffer:true
      },

      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> · <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>'

    }).addTo(map);

    const basemap=base.getMaplibreMap();

    if(initial.directory?.viewportInsets||initial.drive){

      void maplibregl.setRTLTextPlugin(
        'https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.js',
        true
      ).catch(()=>{});

    }

    /* MOTEXA SIGNATURE MAP STYLE */

    function tuneStyle(){

      if(
        !initial.directory?.viewportInsets&&
        !initial.drive
      )return;

      for(const layer of basemap.getStyle().layers||[]){

        const name=layer.id;

        const source=layer['source-layer']||'';

        if(
          /poi|amenity|shop|airport|housenumber|park-label|transit/i.test(name)||
          (
            layer.type==='symbol'&&
            !!layer.layout?.['icon-image']
          )
        ){

          basemap.setLayoutProperty(
            name,
            'visibility',
            'none'
          );

          continue;

        }

        if(layer.type==='background'){

          basemap.setPaintProperty(
            name,
            'background-color',
            light?(initial.directory?'#EBE6DB':'#F0EDE5'):'#211A16'
          );

        }

        if(source==='water'&&layer.type==='fill'){

          basemap.setPaintProperty(
            name,
            'fill-color',
            light?'#DCDDD4':'#292A27'
          );

        }

        if(
          layer.type==='fill'&&
          /park|landcover|landuse/.test(source)
        ){

          basemap.setPaintProperty(
            name,
            'fill-color',
            light?'#DFE3D7':'#2C3029'
          );

        }

        if(
          source==='transportation'&&
          layer.type==='line'
        ){

          const major=
            /motorway|trunk|primary|major|secondary|tertiary/.test(name);

          basemap.setPaintProperty(
            name,
            'line-color',
            light
              ?(major?'#FFFDF8':initial.directory?'#BCAE9C':'#D4C9BA')
              :(major?'#877667':initial.directory?'#5B5045':'#50463C')
          );

          if(/casing/.test(name)){

            basemap.setLayoutProperty(
              name,
              'visibility',
              'none'
            );

          }else{

            if(!major){

              basemap.setPaintProperty(
                name,
                'line-opacity',
                initial.directory?(light?.60:.56):(light?.48:.46)
              );

            }

          }

        }

        if(
          layer.type==='symbol'&&
          layer.layout?.['text-field']
        ){

          basemap.setLayoutProperty(
            name,
            'text-size',
            11.5
          );

          const script=
            language==='ar'?'name:ar':'name:en';

          basemap.setLayoutProperty(
            name,
            'text-field',
            [
              'to-string',
              [
                'coalesce',
                ['get',script],
                ['get','name'],
                ''
              ]
            ]
          );

          basemap.setPaintProperty(
            name,
            'text-color',
            light?'#392518':'#EBDBC8'
          );

          basemap.setPaintProperty(
            name,
            'text-halo-color',
            light?'#FBF4EA':'#211A16'
          );

          basemap.setPaintProperty(
            name,
            'text-halo-width',
            1.1
          );

        }

      }

    }

    basemap.on('style.load',tuneStyle);

    let fadeCover;

    function switchStyle(reduced){

      fadeCover?.remove();
      fadeCover=undefined;

      if(!reduced){

        try{

          const snapshot=new Image();

          snapshot.src=
            basemap.getCanvas().toDataURL();

          snapshot.className='basemap-transition';
          snapshot.alt='';

          base.getPane().appendChild(snapshot);

          fadeCover=snapshot;

        }catch{}

      }

      basemap.setStyle(
        styleUrl(),
        {diff:false}
      );

    }

    basemap.on('idle',()=>{

      const cover=fadeCover;

      if(!cover||!basemap.isStyleLoaded())return;

      fadeCover=undefined;

      cover.style.opacity='0';

      setTimeout(()=>cover.remove(),270);

    });

    let dest;
    let you;
    let casing;
    let line;
    let trail;

    let routeFrame=0;
    let positionFrame=0;
    let first=true;
    let routeFitted=false;
    let directorySignature='';
    let routeSignature='';

    const pins=L.layerGroup().addTo(map);

    const offsets=[
      [0,0],
      [0,-48],
      [0,48],
      [-56,0],
      [56,0],
      [-56,-48],
      [56,-48],
      [-56,48],
      [56,48],
      [0,-96],
      [0,96],
      [-112,0],
      [112,0]
    ];

    /* WORKSHOP PIN ARRANGEMENT */

    function arrangePins(){

      if(!safeInsets)return;

      const placed=[];
      const size=map.getSize();

      const list=pins.getLayers().sort(
        (a,b)=>
          Number(b.options.selected)-
          Number(a.options.selected)
      );

      for(const marker of list){

        const el=marker.getElement();

        if(!el)continue;

        const anchor=map.latLngToContainerPoint(
          marker.options.anchorPoint
        );

        const point=offsets.map(
          ([x,y])=>[
            anchor.x+x,
            anchor.y+y
          ]
        ).find(([x,y])=>

          x>=30&&
          x<=size.x-30&&
          y>=safeInsets.top&&
          y<=size.y-safeInsets.bottom+1&&

          placed.every(
            ([a,b])=>
              Math.abs(x-a)>=56||
              Math.abs(y-b)>=46
          )

        );

        el.style.visibility=point?'':'hidden';

        if(!point)continue;

        placed.push(point);

        marker.setLatLng(
          map.containerPointToLatLng(point)
        );

      }

    }

    map.on('moveend',arrangePins);

    let basemapReady=false;

    basemap.on('idle',()=>{

      if(
        first||
        basemapReady||
        !basemap.isStyleLoaded()
      )return;

      basemapReady=true;
      notice.textContent='';

      send({motexaMap:'tiles'});

    });

    basemap.on('error',()=>{

      if(!basemapReady){

        notice.textContent='Map unavailable';

        send({motexaMap:'error'});

      }

    });

    let previousCommand=0;
    let carAngle;

    const icon=c=>L.divIcon({

      className:c,

      iconSize:[16,16],

      iconAnchor:
        c==='you'&&initial.directory
          ?[4,4]
          :[8,8]

    });

    /* REAL VEHICLE ASSET */

    const driveIcon=()=>{

      const car=document.createElement('img');

      car.alt='';
      car.src='${driveMarker}';

      return L.divIcon({

        className:'drive-car',

        html:car,

        iconSize:[44,70],

        iconAnchor:[22,35]

      });

    };

    function draw(layer,points,options){

      if(
        !Array.isArray(points)||
        points.length<2
      ){

        if(layer)map.removeLayer(layer);

        return null;

      }

      if(layer){

        layer.setLatLngs(points);

        return layer;

      }

      return L.polyline(
        points,
        options
      ).addTo(map);

    }

    /* REALTIME MAP UPDATES */

    window.applyMotexaMap=function(d){

      if(!d||!d.destination)return;

      const p=d.destination;

      if(
        !Number.isFinite(p.latitude)||
        !Number.isFinite(p.longitude)
      )return;

      const ll=[
        p.latitude,
        p.longitude
      ];

      const directory=d.directory;

      const appearance=directory||d.drive;

      document.body.classList.toggle(
        'directory',
        !!directory
      );

      document.body.classList.toggle(
        'quiet',
        !!appearance?.reduced
      );

      document.body.classList.toggle(
        'light',
        !!appearance?.light
      );

      document.body.classList.toggle(
        'drive',
        !!d.drive
      );

      if(appearance){

        const languageChanged=
          language!==appearance.language;

        language=appearance.language;

        if(light!==!!appearance.light){

          light=!!appearance.light;

          switchStyle(appearance.reduced);

        }else if(
          languageChanged&&
          basemap.isStyleLoaded()
        ){

          tuneStyle();

        }

      }

      /* WORKSHOP DIRECTORY */

      if(directory){

        const signature=JSON.stringify(
          directory.pins
        );

        const selectionChanged=
          [...pins.getLayers()].some(
            marker=>
              marker.options.selected!==
              (
                marker.options.pinId===
                directory.selectedId
              )
          );

        if(signature!==directorySignature){

          directorySignature=signature;

          pins.clearLayers();

          directory.pins.forEach((p,i)=>{

            const pill=document.createElement('span');

            pill.textContent=
              Number.isFinite(p.rating)
                ?'★ '+p.rating.toFixed(1)
                :'⌂';

            if(!directory.reduced){

              pill.style.animationDelay=
                Math.min(i,6)*54+'ms';

            }

            const selected=
              p.id===directory.selectedId;

            const marker=L.marker(

              [
                p.point.latitude,
                p.point.longitude
              ],

              {

                alt:p.name,

                title:p.name,

                selected,

                pinId:p.id,

                anchorPoint:[
                  p.point.latitude,
                  p.point.longitude
                ],

                zIndexOffset:selected?1000:0,

                icon:L.divIcon({

                  html:pill,

                  className:
                    'garage-marker'+
                    (selected?' is-selected':''),

                  iconSize:[52,44],

                  iconAnchor:[26,22]

                })

              }

            );

            marker.on('click',()=>send({

              motexaMap:'select',

              id:p.id

            }));

            pins.addLayer(marker);

            marker.getElement()?.setAttribute(
              'aria-pressed',
              String(selected)
            );

          });

        }else if(selectionChanged){

          pins.eachLayer(marker=>{

            const selected=
              marker.options.pinId===
              directory.selectedId;

            marker.options.selected=selected;

            marker.getElement()?.classList.toggle(
              'is-selected',
              selected
            );

            marker.getElement()?.setAttribute(
              'aria-pressed',
              String(selected)
            );

            marker.setZIndexOffset(
              selected?1000:0
            );

          });

        }

        if(dest){

          map.removeLayer(dest);

          dest=null;

        }

      }else{

        if(dest){

          dest.setLatLng(ll);

        }else{

          dest=L.marker(
            ll,
            {icon:icon('pin')}
          ).addTo(map);

        }

      }

      /* SMOOTH VEHICLE MOVEMENT */

      if(d.position){

        const loc=[
          d.position.latitude,
          d.position.longitude
        ];

        if(you){

          cancelAnimationFrame(positionFrame);

          const start=you.getLatLng();

          if(
            d.drive&&
            start.distanceTo(L.latLng(loc))>3
          ){

            carAngle=Math.atan2(

              (loc[1]-start.lng)*
              Math.cos(start.lat*Math.PI/180),

              loc[0]-start.lat

            )*180/Math.PI;

          }

          if(
            !d.animatePosition||
            (
              Math.abs(start.lat-loc[0])+
              Math.abs(start.lng-loc[1])
            )>.02
          ){

            you.setLatLng(loc);

          }else{

            const began=performance.now();

            const advance=t=>{

              if(!you)return;

              const f=Math.min(
                1,
                (t-began)/175
              );

              you.setLatLng([

                start.lat+
                (loc[0]-start.lat)*f,

                start.lng+
                (loc[1]-start.lng)*f

              ]);

              if(f<1){

                positionFrame=
                  requestAnimationFrame(advance);

              }

            };

            positionFrame=
              requestAnimationFrame(advance);

          }

        }else{

          you=L.marker(loc,{

            icon:
              d.drive||directory?.vehicleMarker
                ?driveIcon()
                :icon('you'),

            interactive:false

          }).addTo(map);

        }

        if(
          you.options.vehicleMarker!==
          !!(d.drive||directory?.vehicleMarker)
        ){

          you.options.vehicleMarker=
            !!(d.drive||directory?.vehicleMarker);

          you.setIcon(
            you.options.vehicleMarker
              ?driveIcon()
              :icon('you')
          );

        }

        const element=you.getElement();

        if(element&&(d.drive||directory?.vehicleMarker)){

          const heading=
            Number.isFinite(d.heading)&&
            d.heading>=0
              ?d.heading
              :carAngle;

          const car=element.querySelector('img');

          if(car&&Number.isFinite(heading)){

            const prior=Number(
              car.dataset.heading||heading
            );

            const turn=
              (
                (heading-prior+180)%360+
                360
              )%360-180;

            car.dataset.heading=String(
              prior+turn
            );

            car.style.transform=
              'rotate('+
              car.dataset.heading+
              'deg)';

          }

        }else if(
          element&&
          Number.isFinite(d.heading)
        ){

          let arrow=element.firstElementChild;

          if(!arrow){

            arrow=document.createElement('span');

            element.appendChild(arrow);

          }

          arrow.style.transform=
            'rotate('+d.heading+'deg)';

        }

      }else if(you){

        cancelAnimationFrame(positionFrame);

        map.removeLayer(you);

        you=null;

      }

      /* SIGNATURE CHAMPAGNE ROUTE */

      const nextRoute=d.route?.length
        ?JSON.stringify(d.route)
        :'';

      const changedRoute=
        nextRoute!==routeSignature;

      routeSignature=nextRoute;

      const casingColor=
        light?'#FFFFFF':'#211A16';

      casing=draw(

        casing,

        appearance?d.route:undefined,

        {

          color:casingColor,

          weight:directory?8:11,

          opacity:.95

        }

      );

      casing?.setStyle({
        color:casingColor
      });

      line=draw(

        line,

        d.route,

        {

          color:light?'#94704C':'#D8B68D',

          weight:directory?4.5:6,

          opacity:1

        }

      );

      line?.setStyle({

        color:light?'#94704C':'#D8B68D'

      });

      /* TRAVELED GPS ROUTE */

      trail=draw(

        trail,

        d.trail,

        {

          color:light?'#523B2B':'#F1D9B8',

          weight:6,

          opacity:1

        }

      );

      if(trail){

        trail.setStyle({

          color:light?'#523B2B':'#F1D9B8'

        });

        trail.bringToFront();

      }

      /* SAFE MAP VIEWPORT */

      const insets=

        directory?.viewportInsets||

        (
          d.drive?.covered
            ?{

              top:Math.min(
                220,
                Math.max(
                  0,
                  map.getSize().y-
                  d.drive.covered-100
                )
              ),

              bottom:Math.min(
                d.drive.covered,
                Math.max(
                  0,
                  map.getSize().y-100
                )
              ),

              left:38,

              right:65

            }
            :null
        );

      safeInsets=insets;

      const nextInsets=JSON.stringify(insets);

      const changedInsets=
        nextInsets!==previousInsets;

      previousInsets=nextInsets;

      document.body.style.setProperty(

        '--map-credit-bottom',

        (insets?.bottom||0)+'px'

      );

      const padding=insets
        ?{

          paddingTopLeft:[
            insets.left,
            insets.top
          ],

          paddingBottomRight:[
            insets.right,
            insets.bottom
          ]

        }
        :{

          padding:[35,40]

        };

      const fit=(bounds,animate)=>{

        if(animate){

          map.flyToBounds(bounds,{

            ...padding,

            maxZoom:15.5,

            duration:.30

          });

        }else{

          map.fitBounds(bounds,{

            ...padding,

            maxZoom:15.5,

            animate:false

          });

        }

      };

      /* INITIAL CAMERA */

      if(first){

        if(directory){

          const points=directory.pins.map(
            p=>[
              p.point.latitude,
              p.point.longitude
            ]
          );

          if(you){

            points.push(you.getLatLng());

          }

          if(!line){

            if(points.length>1){

              fit(
                L.latLngBounds(points),
                !!insets&&!directory.reduced
              );

            }else{

              map.setView(ll,14);

            }

          }

        }else{

          map.setView(ll,15);

          if(line){

            map.fitBounds(
              line.getBounds(),
              {padding:[25,25]}
            );

          }else if(you){

            map.fitBounds(

              L.latLngBounds([
                ll,
                you.getLatLng()
              ]),

              {

                padding:[35,35],

                maxZoom:16

              }

            );

          }

        }

        first=false;

      }

      /* FIT ROUTE AND SELECTED WORKSHOPS */

      if(

        line&&

        (
          directory||d.drive
            ?changedRoute||changedInsets
            :!routeFitted
        )

      ){

        const bounds=line.getBounds();

        if(directory){

          directory.pins.forEach(p=>

            bounds.extend([

              p.point.latitude,

              p.point.longitude

            ])

          );

          if(you){

            bounds.extend(
              you.getLatLng()
            );

          }

        }

        fit(
          bounds,
          !!insets&&!appearance?.reduced
        );

        routeFitted=true;

        if(directory&&changedRoute){

          cancelAnimationFrame(routeFrame);

          if(!directory.reduced){

            routeFrame=requestAnimationFrame(()=>{

              const path=line?.getElement();

              if(!path||!path.animate)return;

              const len=path.getTotalLength();

              path.animate(

                [

                  {

                    strokeDasharray:len+' '+len,

                    strokeDashoffset:len

                  },

                  {

                    strokeDasharray:len+' '+len,

                    strokeDashoffset:0

                  }

                ],

                {

                  duration:300,

                  easing:'cubic-bezier(.22,1,.36,1)'

                }

              );

            });

          }

        }

      }

      /* FLOATING NAVIGATION COMMANDS */

      if(

        d.drive?.command&&

        d.drive.command.id!==previousCommand

      ){

        previousCommand=d.drive.command.id;

        if(d.drive.command.action==='zoom-in'){

          map.zoomIn();

        }else if(
          d.drive.command.action==='zoom-out'
        ){

          map.zoomOut();

        }else if(d.drive.command.action==='recenter'){
          map.panTo(you?.getLatLng()||ll,{animate:!d.drive.reduced});
        }else if(line){

          fit(
            line.getBounds(),
            !d.drive.reduced
          );

        }else{

          map.setView(

            you?.getLatLng()||ll,

            15,

            {

              animate:!d.drive.reduced

            }

          );

        }

      }

      if(!d.route?.length){

        routeFitted=false;

      }

      map.invalidateSize();

      arrangePins();

    };

    /* LOCATION PICKER */

    map.on('click',e=>send({

      motexaMap:'pick',

      latitude:e.latlng.lat,

      longitude:e.latlng.lng

    }));

    window.applyMotexaMap(initial);

  }catch{

    window.applyMotexaMap=()=>{};

    notice.textContent='Map unavailable';

    send({motexaMap:'error'});

  }

};

window.addEventListener('message',e=>{

  if(

    e.source===window.parent&&

    e.data?.motexaMap==='update'

  ){

    window.applyMotexaMap(e.data);

  }

});

send({motexaMap:'ready'});

</script>

</body>
</html>
`;
