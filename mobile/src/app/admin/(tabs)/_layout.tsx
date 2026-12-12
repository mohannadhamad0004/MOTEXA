
import FloatingRoleTabs from "../../../components/FloatingRoleTabs";



import { Text } from "../../../components/MotexaVisual";
import { useAppearance } from "../../../components/Appearance";
import { useLanguage } from "../../../i18n/LanguageContext";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Tabs, router } from "expo-router";
import {MechanicApiError, mechanicApi} from "../../../components/mechanic-api";
import {MechanicButton} from "../../../components/MechanicUI";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
type AuthStatus = "checking" | "authorized" | "sign-in" | "mechanic-admin" | "forbidden" | "retry";

export default function AdminLayout() {
  const { dark } = useAppearance();
  const { isArabic } = useLanguage();
  const [attempt, retry] = useState(0);
  const insets = useSafeAreaInsets();
  const [authStatus, setAuthStatus] = useState<AuthStatus>("checking");

  useEffect(() => {
    let mounted = true;

    const verifyAdmin = async () => {
      try {
        const {user} = await mechanicApi<{user:{role:string;status:string;adminPermissions:{permission:string}[]}}>("/api/auth/me");
        if (!mounted) return;
        if (user.status !== "ACTIVE") {
          setAuthStatus("forbidden");
        } else if (user.role === "SUPER_ADMIN") {
          setAuthStatus("authorized");
        } else if (user.role === "ADMIN" && user.adminPermissions.some(({permission}) => permission === "MANAGE_MECHANICS")) {
          setAuthStatus("mechanic-admin");
        } else {
          setAuthStatus("forbidden");
        }
      } catch (error) {
        if (!mounted) return;
        if (error instanceof MechanicApiError && error.status === 401) setAuthStatus("sign-in");
        else if (error instanceof MechanicApiError && error.status === 403) setAuthStatus("forbidden");
        else setAuthStatus("retry");
      }
    };

    verifyAdmin();

    return () => {
      mounted = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (authStatus === "sign-in") router.replace({pathname:"/auth/login",params:{selectedRole:"super-admin"}});
    if (authStatus === "mechanic-admin") router.replace("/mechanics-admin");
    if (authStatus === "forbidden") router.replace("/choose-role");
  }, [authStatus]);

  if (authStatus !== "authorized") {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: dark ? "#30231B" : "#FFF9EF",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {authStatus === "retry" ? <View style={{width:"100%",maxWidth:420,padding:20,gap:12}}>
          <Text accessibilityLiveRegion="polite" style={{color:dark?"#FFF9EF":"#30231B",textAlign:"center"}}>
            {isArabic?"تعذّر التحقق من الوصول. تحقّق من الاتصال وحاول مجددًا.":"Could not verify access. Check your connection and retry."}
          </Text>
          <MechanicButton label={isArabic?"إعادة المحاولة":"Retry"} onPress={()=>{setAuthStatus("checking");retry(value=>value+1);}}/>
        </View> : <ActivityIndicator size="large" color="#C98B5B" />}
      </View>
    );
  }

  return (
    <Tabs
      tabBar={({state,descriptors,navigation})=><View style={{paddingHorizontal:12,paddingTop:0,paddingBottom:Math.max(insets.bottom,8),backgroundColor:dark?'#30231B':'#F3DFC4'}}>
        <FloatingRoleTabs tabSemantics selected={state.routes[state.index].key} items={state.routes.map(route=>({key:route.key,label:descriptors[route.key].options.title??route.name,icon:({index:'home-outline',administration:'shield-checkmark-outline',providers:'people-outline',requests:'clipboard-outline',more:'grid-outline'} as const)[route.name as 'index'|'administration'|'providers'|'requests'|'more']??'grid-outline'}))}
          onSelect={key=>{const route=state.routes.find(route=>route.key===key);if(!route)return;const event=navigation.emit({type:'tabPress',target:key,canPreventDefault:true});if(state.routes[state.index].key!==key&&!event.defaultPrevented)navigation.navigate(route.name,route.params);}}
          onLongPress={key=>{navigation.emit({type:'tabLongPress',target:key});}}/>
      </View>}
      screenOptions={{
        headerShown: false,
        tabBarActiveBackgroundColor: "transparent",
        tabBarLabel: ({ children, color }) => (
          <Text
            style={{
              fontSize: 12,
              fontWeight: "700",
              color,
              lineHeight: 19,
              marginTop: 2,
            }}
          >
            {children}
          </Text>
        ),
        tabBarLabelPosition: "below-icon",
        tabBarItemStyle: { marginHorizontal: 2 },
        tabBarActiveTintColor: dark ? "#332218" : "#FFF9F0",
        tabBarInactiveTintColor: dark ? "#DECAAE" : "#725642",
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
        },
        tabBarStyle: {
          backgroundColor: dark ? "#35291F" : "#FFF9EF",
          borderTopWidth: 0,
          borderRadius: 35,
          marginHorizontal: 16,
          marginBottom: Math.max(insets.bottom, 12),
          height: 74,
          paddingTop: 8,
          paddingBottom: 8,
          paddingHorizontal: 7,
          elevation: 5,
          shadowColor: "#4F2D17",
          shadowOffset: { width: 0, height: 5 },
          shadowOpacity: 0.12,
          shadowRadius: 14,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: isArabic ? "الرئيسية" : "Home",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "home" : "home-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen name="administration" options={{title:isArabic?'الأدمن':'Team',tabBarIcon:({color})=><Ionicons name="shield-checkmark-outline" size={22} color={color}/>}}/>
      <Tabs.Screen
        name="providers"
        options={{
          title: isArabic ? "المزودون" : "Providers",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "people" : "people-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="requests"
        options={{
          title: isArabic ? "الطلبات" : "Requests",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "clipboard" : "clipboard-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="more"
        options={{
          title: isArabic ? "المزيد" : "More",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "menu" : "menu-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}
