import SpatialVehiclePhotoSheet from "./SpatialVehiclePhotoSheet";
import IntelligenceWorkspace from './IntelligenceWorkspace';
import type {IntelligenceServiceSeed,ServiceHandoff,ServiceMode} from './intelligence-api';
import OwnerServicePortal from "./OwnerServicePortal";
import OwnerPreviewNavigator from "./OwnerPreviewNavigator";
import OnlineConsultationWorkspace from "./OnlineConsultationWorkspace";
import type {Handoff} from "./consultation-api";
import MobileMechanicBooking from "./MobileMechanicBooking";
import MobileServiceDetail from "./MobileServiceDetail";
import CustomerServiceInbox from "./CustomerServiceInbox";
import MobileServiceUpdate from "./MobileServiceUpdate";
import WorkshopJourney from "./WorkshopJourney";
import WorkshopJourneyPreview from "./WorkshopJourneyPreview";
import OwnerShowcasePlayer, { type ShowcaseStage } from "./OwnerShowcasePlayer";
import OwnerLoading from "./OwnerLoading";
import {
  Button as MechanicButton,
  JourneyState,
  StepRoad,
  SummaryChip,
  BookingRoadProvided,
  type BookingRoadStep,
} from "./design-system";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ScrollView,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  View,
} from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import CustomerType from "./CustomerType";
import OwnerWorkspacePage from "./OwnerWorkspacePage";
import { Text } from "./MotexaVisual";
import { MechanicNote, useMechanicTheme } from "./MechanicUI";
import FloatingRoleTabs from "./FloatingRoleTabs";
import { SpatialWorkshopShell } from "./SpatialWorkshopShell";
import SpatialVehicle from "./SpatialVehicle";
import SpatialService from "./SpatialService";
import SpatialProblem from "./SpatialProblem";
import SpatialReception from "./SpatialReception";
import SpatialBooking, { VisitReviewDock } from "./SpatialBooking";
import SpatialWorkshopProfile from "./SpatialWorkshopProfile";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import CustomerJourneyMotion from "./CustomerJourneyMotion";
import CustomerRoadBackdrop from "./CustomerRoadBackdrop";
import CustomerAccount from "./CustomerAccount";
import CustomerRequests from "./CustomerRequests";
import OwnerHome from "./OwnerHome";
import CustomerServiceDock from "./CustomerServiceDock";
import Pressable from "./MotionPressable";
import OwnerGarage from "./OwnerGarage";
import {
  OwnerServiceVehicleCTA,
  OwnerServiceVehiclePhoto,
} from "./OwnerServiceVehicle";
import { OwnerIconButton } from "./OwnerUI";
import { OwnerMechanicProfile, useOwnerModeLabel } from "./OwnerMechanics";
import { previewWorkshops } from "./data/mock";
import WorkshopProfile, { type WorkshopProfileRoute } from "./WorkshopProfile";
import WorkshopVisitDirectory from "./WorkshopVisitDirectory";
import OwnerMechanicDirectory from "./OwnerMechanicJourneyDirectory";
import OwnerBooking, {
  OwnerRequestSent,
  type OwnerBookingValues,
} from "./OwnerBooking";
import {
  vehicleName,
  type OwnerVehicle,
  type OwnerVehicleInput,
  type OwnerMechanic,
  type OwnerRequest,
  type OwnerAccount,
  type OwnerTransport,
} from "./OwnerTypes";
import { mechanicApi, MechanicApiError } from "./mechanic-api";
import { createCustomerPreviewApi } from "./customer-preview-api";
import * as Store from "./SessionStore";
import {workshopDraftPages, workshopDraftStore, type WorkshopDraft} from "./owner-workshop-draft";

type Page =
  | "workshop-ready"
  | "problem"
  | "home"
  | "garage"
  | "requests"
  | "account"
  | "modes"
  | "vehicle"
  | "vehicle-photo"
  | "mechanics"
  | "profile"
  | "request"
  | "review"
  | "submitted"
  | "intelligence"
  | "soon"
  | "preview-map"
  | "workshop-drive"
  | "mobile-booking"
  | "mobile-detail"
  | "online-consultation";
const key = () =>
  Date.now().toString(36) +
  "-" +
  Math.random().toString(36).slice(2) +
  "-" +
  Math.random().toString(36).slice(2);
const bookingSteps: Partial<Record<Page, BookingRoadStep>> = {
  modes: 1,
  problem: 1,
  vehicle: 2,
  "vehicle-photo": 2,
  mechanics: 3,
  profile: 3,
  request: 4,
  review: 5,
  submitted: 5,
};
const englishWorkshopProblem = [
  "Strange engine noise",
  "A rattle when I start the engine.",
] as const;
const arabicWorkshopProblem = [
  "صوت غريب بالمحرك",
  "في صوت طقطقة لما أشغّل المحرك.",
] as const;
const initialBooking: OwnerBookingValues = {
  title: "",
  description: "",
  phone: "",
  address: "",
};

export default function OwnerWorkspace({
  previewOnly = false,
  startAtModes = false,
}: {
  previewOnly?: boolean;
  startAtModes?: boolean;
}) {
  return previewOnly ? (
    <CustomerType>
      <Workspace preview startAtModes={startAtModes} />
    </CustomerType>
  ) : (
    <CustomerType>
      <Workspace preview={false} />
    </CustomerType>
  );
}
function Workspace({
  preview,
  startAtModes = false,
}: {
  preview: boolean;
  startAtModes?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [profileRoute, setProfileRoute] = useState<WorkshopProfileRoute>();
  const [selectedWorkshop, setSelectedWorkshop] = useState<OwnerMechanic>();
  const [modeReady, setModeReady] = useState(false);
  const [ownerId, setOwnerId] = useState("");
  const [resumedDirectory, setResumedDirectory] = useState(false);
  const [savedWorkshop, setSavedWorkshop] = useState<{
    draft: WorkshopDraft;
    issuePhotoBase64?: string;
  }>();
  const [serviceVehicleId, setServiceVehicleId] = useState("");
  const m = useMechanicTheme(),
    t = m.t,
    modeLabel = useOwnerModeLabel();
  const [demo] = useState(() =>
      preview ? createCustomerPreviewApi(m.ar) : null,
    ),
    api: OwnerTransport = demo || mechanicApi;
  const { screen, showcase, ownerEntry } = useLocalSearchParams<{
    screen?: string;
    showcase?: string;
    ownerEntry?: string;
    demo?: string;
  }>();
  const [showcaseActive, setShowcaseActive] = useState(
    preview && showcase === "1",
  );
  const [onlineId, setOnlineId] = useState("");
  const [intelligenceVehicleId, setIntelligenceVehicleId] = useState("");
  const [assessmentHandoff,setAssessmentHandoff]=useState<ServiceHandoff>();
  const [intelligenceSeed,setIntelligenceSeed]=useState<IntelligenceServiceSeed>();
  const [onlineAssessment,setOnlineAssessment]=useState<ServiceHandoff>();
  const [onlineSeed,setOnlineSeed]=useState<IntelligenceServiceSeed>();
  const [onlineReturn,setOnlineReturn] = useState<"modes"|"requests">("requests");
  const [handoff,setHandoff] = useState<Handoff|null>(null);
  const mobileScroll = useRef<ScrollView>(null);
  const consultationScroll = useRef<ScrollView>(null);
  const [mobileRequestId, setMobileRequestId] = useState("");
  const [mobileDetailReturn, setMobileDetailReturn] = useState<"modes" | "requests">("requests");
  const [driveRequest, setDriveRequest] = useState<OwnerRequest | null>(null);
  const [garageDetails, setGarageDetails] = useState(false),
    [garageEntry, setGarageEntry] = useState(0),
    [requestVehicle, setRequestVehicle] = useState<{
      id: string;
      name: string;
    } | null>(null);
  const [soonKey, setSoonKey] = useState<"ai" | "parts" | "towing">("ai");
  const [page, setPage] = useState<Page>(
      !preview && screen === "intelligence"
        ? "intelligence"
        : preview && screen === "workshop"
        ? "mechanics"
        : preview && screen === "preview-map"
          ? "preview-map"
          : preview && screen === "vehicle"
            ? "vehicle"
            : preview && startAtModes
              ? "modes"
              : preview && screen === "garage"
                ? "garage"
                : "home",
    ),
    [account, setAccount] = useState<OwnerAccount>({
      fullName: "",
      phoneNumber: null,
      email: "",
    }),
    [vehicles, setVehicles] = useState<OwnerVehicle[]>([]),
    [selectedId, setSelectedId] = useState(""),
    [requests, setRequests] = useState<OwnerRequest[]>([]);
  const [loaded, setLoaded] = useState(false),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [authError, setAuthError] = useState(false),
    [focused, setFocused] = useState(true),
    [paused, setPaused] = useState(false),
    [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState("WORKSHOP"),
    [city, setCity] = useState(""),
    [mechanics, setMechanics] = useState<OwnerMechanic[]>([]),
    [searching, setSearching] = useState(false),
    [searched, setSearched] = useState(false),
    [professional, setProfessional] = useState<OwnerMechanic | null>(null),
    [booking, setBooking] = useState<OwnerBookingValues>(initialBooking),
    [lastSent, setLastSent] = useState<OwnerRequest | null>(null),
    [cancelId, setCancelId] = useState("");

  const workshopItems = useMemo(() => {
    if (mode !== "WORKSHOP") return mechanics;
    if (!preview) {
      const specialty = intelligenceSeed?.specialty??assessmentHandoff?.draft?.specialty;
      if (!specialty) return mechanics;
      return [...mechanics].sort((first, second) =>
        Number(second.specializations.includes(specialty)) - Number(first.specializations.includes(specialty)),
      );
    }
    const localized = previewWorkshops(m.ar);
    return mechanics.map(
      (item) => localized.find((entry) => entry.userId === item.userId) || item,
    );
  }, [intelligenceSeed?.specialty, assessmentHandoff?.draft?.specialty, mechanics, m.ar, mode, preview]);
  const operating = useRef(false),
    pendingLoad = useRef(false),
    loadEpoch = useRef(0),
    searchEpoch = useRef(0),
    firstLoaded = useRef(false),
    carKey = useRef({ body: "", id: "" }),
    requestKey = useRef({ body: "", id: "" });
  const recoveredSubmissionKey = useRef<string | undefined>(undefined);
  const pendingWorkshopDraft = useRef<{owner: string; draft: WorkshopDraft} | null>(null);
  const queuedWorkshopDraft = useRef("");
  const activeDraftPage = page === "vehicle-photo" ? "vehicle" : workshopDraftPages.find(step => step === page);
  const draftSnapshot = useMemo<WorkshopDraft | null>(() => {
    if (preview || !loaded || authError || mode !== "WORKSHOP" || !activeDraftPage || handoff || assessmentHandoff) return null;
    if (activeDraftPage === "modes" && !modeReady) return null;
    const {title, description, phone, address, preferredVisitAt} = booking;
    return {version: 1, page: activeDraftPage, vehicleId: serviceVehicleId,
      mechanicId: ["profile","request","review"].includes(activeDraftPage) ? professional?.userId : selectedWorkshop?.userId,
      modeReady, city, booking: {title, description, phone, address, preferredVisitAt}};
  }, [preview, loaded, authError, mode, activeDraftPage, handoff, assessmentHandoff, booking,
      serviceVehicleId, professional?.userId, selectedWorkshop?.userId, modeReady, city]);

  const savePendingWorkshopDraft = useCallback(async () => {
    const pending = pendingWorkshopDraft.current;
    if (!pending) return;
    const snapshot = JSON.stringify(pending);
    if (snapshot === queuedWorkshopDraft.current) return;
    queuedWorkshopDraft.current = snapshot;
    try { await workshopDraftStore.write(pending.owner, pending.draft); }
    catch { if (queuedWorkshopDraft.current === snapshot) queuedWorkshopDraft.current = ""; }
  }, []);

  useEffect(() => {
    if (!ownerId || !draftSnapshot) return;
    pendingWorkshopDraft.current = {owner: ownerId, draft: {
      ...draftSnapshot, submissionKey: requestKey.current.id || recoveredSubmissionKey.current,
    }};
    const timer = setTimeout(() => void savePendingWorkshopDraft(), 240);
    return () => clearTimeout(timer);
  }, [ownerId, draftSnapshot, savePendingWorkshopDraft]);

  useEffect(() => {
    const lifecycle = AppState.addEventListener("change", state => {
      if (state !== "active") void savePendingWorkshopDraft();
    });
    return () => { lifecycle.remove(); void savePendingWorkshopDraft(); };
  }, [savePendingWorkshopDraft]);
  const vehicle =
    vehicles.find((v) => v.id === selectedId) ||
    vehicles.find((v) => v.isActive) ||
    vehicles[0];
  const serviceVehicle = vehicles.find((v) => v.id === serviceVehicleId);
  const vehicleToConfirm = serviceVehicle || vehicle;
  const message = (e: unknown) => {
    if (e instanceof MechanicApiError) {
      if (e.status === 401)
        return t(
          "Your session expired. Sign in to continue.",
          "انتهت جلستك. سجّل الدخول للمتابعة.",
        );
      if (e.status === 403)
        return t(
          "This action is unavailable. Refresh and review your selection.",
          "هذا الإجراء غير متاح. حدّث البيانات وراجع اختيارك.",
        );
      if (e.status === 404)
        return t(
          "This item is no longer available. Refresh and choose again.",
          "هذا الخيار لم يعد متاحًا. حدّث الصفحة واختر مجددًا.",
        );
      if (e.status === 409)
        return t(
          "The details changed. Refresh and review them before retrying.",
          "تغيّرت البيانات. حدّثها وراجعها قبل إعادة المحاولة.",
        );
      if (e.status === 400)
        return t(
          "Review the required details and try again.",
          "راجع البيانات المطلوبة وحاول مجددًا.",
        );
    }
    return t(
      "Could not connect. Your saved data remains in your account. Try again.",
      "تعذر الاتصال. بياناتك المحفوظة باقية بحسابك. حاول مجددًا.",
    );
  };
  function report(e: unknown) {
    setError(message(e));
    if (e instanceof MechanicApiError && e.status === 401) setAuthError(true);
  }
  const seedProblem = m.ar ? arabicWorkshopProblem : englishWorkshopProblem;
  const restoreWorkshopDraft = useCallback(async (
    draft: WorkshopDraft,
    isCurrent: () => boolean,
    issuePhotoBase64?: string,
  ) => {
    const {page: step, mechanicId, booking: savedBooking} = draft;
    let restoredPage: WorkshopDraft["page"] = step === "review" ? "request" : step;
    let savedMechanic: OwnerMechanic | null = null;
    let directory: OwnerMechanic[] = [];
    let foundDirectory = false;
    if (["profile","request"].includes(restoredPage)) {
      if (mechanicId) {
        try {
          const result = await api<{mechanic: OwnerMechanic}>(
            "/api/customer/mechanics/" + encodeURIComponent(mechanicId) + "?mode=WORKSHOP");
          savedMechanic = result.mechanic;
        } catch { /* The directory lets the owner choose a currently available workshop. */ }
      }
      if (!savedMechanic) restoredPage = "mechanics";
    }
    if (restoredPage === "mechanics") {
      try {
        const result = await api<{mechanics: OwnerMechanic[]}>(
          "/api/customer/mechanics?mode=WORKSHOP&city=" + encodeURIComponent(draft.city));
        directory = result.mechanics;
        foundDirectory = true;
      } catch { /* A failed revalidation still leaves the saved problem and car available. */ }
    }
    if (!isCurrent()) return undefined;
    if (restoredPage === "mechanics" && !foundDirectory) restoredPage = "vehicle";
    const futureVisit = savedBooking.preferredVisitAt && Date.parse(savedBooking.preferredVisitAt) > Date.now();
    setBooking({title: savedBooking.title, description: savedBooking.description, phone: savedBooking.phone,
      address: savedBooking.address, preferredVisitAt: futureVisit ? savedBooking.preferredVisitAt : undefined, issuePhotoBase64});
    setMode("WORKSHOP");
    setModeReady(draft.modeReady);
    setCity(draft.city);
    setServiceVehicleId(draft.vehicleId);
    setProfessional(savedMechanic);
    setSelectedWorkshop(directory.find(item => item.userId === mechanicId));
    setMechanics(directory);
    setSearched(foundDirectory);
    setResumedDirectory(true);
    requestKey.current = {body: '', id: ''};
    recoveredSubmissionKey.current = draft.submissionKey;
    return restoredPage;
  }, [api]);
  const load = useCallback(async () => {
    if (pendingLoad.current) return;
    pendingLoad.current = true;
    const epoch = ++loadEpoch.current;
    setLoading(true);
    try {
      const me = await api<{ user: { id?: string; role: string } }>("/api/auth/me");
      if (me.user.role !== "CUSTOMER")
        throw new MechanicApiError("Car owner account required.", 403);
      const signedInOwner = preview ? "" : me.user.id || "";
      const [a, v, r, draft] = await Promise.all([
        api<{ account: OwnerAccount }>("/api/customer/account"),
        api<{ vehicles: OwnerVehicle[] }>("/api/customer/vehicles"),
        api<{ requests: OwnerRequest[] }>("/api/service-requests/customer"),
        signedInOwner && !firstLoaded.current && screen !== "intelligence"
          ? workshopDraftStore.read(signedInOwner) : Promise.resolve(null),
      ]);
      if (epoch !== loadEpoch.current) return;
      setOwnerId(signedInOwner);
      setAccount(a.account);
      setVehicles(v.vehicles);
      setSelectedId(
        (v.vehicles.find((v) => v.isActive) || v.vehicles[0])?.id || "",
      );
      setRequests(r.requests);
      setBooking((old) => ({
        ...old,
        phone: old.phone || a.account.phoneNumber || "",
      }));
      if (
        !firstLoaded.current &&
        preview &&
        (screen === "workshop" || screen === "vehicle") &&
        v.vehicles.length
      ) {
        const chosen = v.vehicles.find((car) => car.isActive) || v.vehicles[0];
        setServiceVehicleId(chosen.id);
        setModeReady(true);
        setBooking({
          title: seedProblem[0],
          description: seedProblem[1],
          phone: a.account.phoneNumber || "",
          address: "",
        });
        if (screen === "workshop") {
          setSearching(true);
          try {
            const directory = await api<{ mechanics: OwnerMechanic[] }>(
              "/api/customer/mechanics?mode=WORKSHOP",
            );
            setMechanics(directory.mechanics);
            setSearched(true);
          } finally {
            setSearching(false);
          }
        }
      }
      if (draft && v.vehicles.some(car => car.id === draft.vehicleId)) {
        setSavedWorkshop({draft});
        if (ownerEntry !== "home") {
          const restoredPage = await restoreWorkshopDraft(draft, () => epoch === loadEpoch.current);
          if (!restoredPage) return;
          setPage(restoredPage);
        }
      } else if (!preview && ownerEntry !== "home" && !firstLoaded.current && !v.vehicles.length) {
        setPage("garage");
      }
      firstLoaded.current = true;
      setLoaded(true);
      setAuthError(false);
      setError("");
    } catch (e) {
      if (epoch === loadEpoch.current) {
        setError(
          e instanceof MechanicApiError && e.status === 401
            ? "SESSION_EXPIRED"
            : e instanceof MechanicApiError && e.status === 403
              ? "OWNER_ACCOUNT_REQUIRED"
              : "LOAD_FAILED",
        );
        if (e instanceof MechanicApiError && [401, 403].includes(e.status))
          setAuthError(true);
      }
    } finally {
      pendingLoad.current = false;
      if (epoch === loadEpoch.current) setLoading(false);
    }
  }, [api, preview, screen, ownerEntry, seedProblem, restoreWorkshopDraft]);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      void load();
      return () => {
        setFocused(false);
        loadEpoch.current++;
        searchEpoch.current++;
      };
    }, [load]),
  );
  useEffect(() => {
    if (
      !focused ||
      busy ||
      preview ||
      !loaded ||
      ![
        "home",
        "requests",
        "mechanics",
        "submitted",
        "workshop-drive",
      ].includes(page)
    )
      return;
    const timer = setInterval(() => {
        if (AppState.currentState !== "background") void load();
      }, 15000),
      sub = AppState.addEventListener("change", (state) => {
        if (state === "active") void load();
      });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [focused, busy, preview, loaded, page, load]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  async function previewStep(next: string) {
    if (!preview) return;
    if (next === "signup" || next === "login") {
      router.push({
        pathname: next === "signup" ? "/auth/signup" : "/auth/login",
        params: { selectedRole: "customer" },
      });
      return;
    }
    if (next === "first-car") {
      setVehicles([]);
      setRequests([]);
      setSelectedId("");
      go("garage");
      return;
    }
    const sampleRequests = await api<{ requests: OwnerRequest[] }>(
      "/api/service-requests/customer",
    );
    setRequests(sampleRequests.requests);
    const saved = await api<{ vehicles: OwnerVehicle[] }>(
      "/api/customer/vehicles",
    );
    setVehicles(saved.vehicles);
    setSelectedId(
      saved.vehicles.find((v) => v.isActive)?.id || saved.vehicles[0]?.id || "",
    );
    if (next === "modes" || next === "vehicle") {
      setMode("WORKSHOP");
      setModeReady(true);
      setServiceVehicleId(
        (saved.vehicles.find((v) => v.isActive) || saved.vehicles[0])?.id || "",
      );
    }
    if (["profile", "request", "review", "mechanics"].includes(next)) {
      const result = await api<{ mechanics: OwnerMechanic[] }>(
        "/api/customer/mechanics?mode=WORKSHOP",
      );
      setMode("WORKSHOP");
      setModeReady(true);
      setServiceVehicleId(
        (saved.vehicles.find((v) => v.isActive) || saved.vehicles[0])?.id || "",
      );
      setMechanics(result.mechanics);
      setSearched(true);
      setProfessional(result.mechanics[0] || null);
      setBooking({
        title: t("Engine noise inspection", "فحص صوت المحرك"),
        description: t(
          "There’s a rattling noise when I start the car.",
          "في صوت طقطقة لما أشغّل السيارة.",
        ),
        phone: "0599999999",
        address: "",
      });
    }
    if (next === "submitted") {
      const result = await api<{ requests: OwnerRequest[] }>(
        "/api/service-requests/customer",
      );
      setLastSent({ ...result.requests[0], status: "NEW" });
    }
    go(next as Page);
  }
  async function playShowcaseStage(stage: ShowcaseStage) {
    if (!preview || !showcaseActive) return;
    if (stage === "submitted") {
      await send();
      return;
    }
    await previewStep(stage);
  }
  function openShowcase() {
    if (preview) {
      setShowcaseActive(true);
      return;
    }
    router.push({
      pathname: "/customer-care-review",
      params: { showcase: "1" },
    });
  }
  function go(next: Page) {
    if (next === "home" && ownerId) {
      if (draftSnapshot && draftSnapshot.vehicleId) {
        const draft = {...draftSnapshot, submissionKey: requestKey.current.id || recoveredSubmissionKey.current};
        pendingWorkshopDraft.current = {owner: ownerId, draft};
        setSavedWorkshop({draft, issuePhotoBase64: booking.issuePhotoBase64});
        void savePendingWorkshopDraft();
      } else {
        const pending = pendingWorkshopDraft.current;
        if (pending?.owner === ownerId && pending.draft.vehicleId) {
          setSavedWorkshop(current => current?.draft === pending.draft ? current : {draft: pending.draft});
          void savePendingWorkshopDraft();
        }
      }
    }
    if (["modes","home","requests","intelligence","garage"].includes(next)) {
      setAssessmentHandoff(undefined);
      setIntelligenceSeed(undefined);
    }
    if (next !== "mobile-booking") setIntelligenceVehicleId("");
    setGarageDetails(false);
    if (
      next !== "workshop-drive" && next !== "mobile-detail" &&
      !(page === "mobile-detail" && next === "requests") &&
      !(page === "workshop-drive" && next === "requests")
    )
      setRequestVehicle(null);
    if (next === "garage") setGarageEntry((v) => v + 1);
    searchEpoch.current++;
    setSearching(false);
    setExpanded(false);
    setCancelId("");
    setError("");
    setNotice("");
    setPage(next);
  }
  function openOnlineConsultation(id = "", returnTo: "modes"|"requests" = "requests") {
    setOnlineAssessment(undefined);
    setOnlineSeed(undefined);
    setOnlineId(id);
    setOnlineReturn(returnTo);
    go("online-consultation");
  }
  function followIntelligence(mode: ServiceMode, seed:IntelligenceServiceSeed, assessment?: ServiceHandoff) {
    if(mode==='ONLINE'){
      openOnlineConsultation("", "modes");
      setOnlineSeed(seed);
      setOnlineAssessment(assessment);
      return;
    }
    setAssessmentHandoff(assessment);
    setIntelligenceSeed(seed);
    const selected = vehicles.find(item => item.id === seed.vehicleId);
    setIntelligenceVehicleId(selected?.id ?? "");
    setHandoff(null);
    setSelectedWorkshop(undefined);
    setMode(mode);
    setModeReady(true);
    setServiceVehicleId(selected?.id || vehicle?.id || "");
    setBooking({ ...initialBooking, phone: account.phoneNumber || "", ...(assessment?{
      title:t("Intelligence assessment follow-up","متابعة تقييم موتكسا"),
      description:assessment.draft?.note||t("The Intelligence assessment is attached to the request.","تقييم موتكسا مرفق بطلب الخدمة."),
    }:{}) });
    if (mode === "ON_SITE") go("mobile-booking");
    else go(selected || vehicle ? "problem" : "garage");
  }
  function openOwnerService(service: "ai" | "parts" | "towing") {
    if (busy) return;
    if (service === "ai" && !preview) {
      go("intelligence");
      return;
    }
    setSoonKey(service);
    go("soon");
  }
  function followConsultation(source: Handoff) {
    if (!vehicles.some(car => car.id === source.vehicleId)) {
      go("garage");
      setNotice(t("The original vehicle is no longer in your garage.", "المركبة الأصلية لم تعد في مرآبك."));
      return;
    }
    setAssessmentHandoff(undefined);
    setHandoff(source);
    setMode(source.outcome);
    setModeReady(true);
    setServiceVehicleId(source.vehicleId);
    setBooking({...initialBooking,title:source.title,description:source.description.slice(0,2000),phone:account.phoneNumber || ""});
    go(source.outcome === "WORKSHOP" ? "vehicle" : "mobile-booking");
  }
  function openMobileRequest(id: string, returnTo: "modes" | "requests" = "requests") {
    setMobileRequestId(id);
    setMobileDetailReturn(returnTo);
    go("mobile-detail");
    void load();
  }
  async function perform<T>(task: () => Promise<T>): Promise<T> {
    if (operating.current)
      throw Error(
        t("Wait for the current action.", "انتظر اكتمال الإجراء الحالي."),
      );
    operating.current = true;
    setBusy(true);
    setError("");
    try {
      return await task();
    } catch (e) {
      if (e instanceof MechanicApiError && e.status === 401) setAuthError(true);
      if (e instanceof MechanicApiError && e.status === 409) void load();
      throw new Error(message(e));
    } finally {
      operating.current = false;
      setBusy(false);
    }
  }
  async function selectVehicle(v: OwnerVehicle) {
    await perform(async () => {
      const data = await api<{ vehicle: OwnerVehicle }>(
        "/api/customer/vehicles/" + v.id + "/select",
        "POST",
        {},
      );
      setVehicles((old) =>
        old.map((car) =>
          car.id === data.vehicle.id
            ? data.vehicle
            : { ...car, isActive: false },
        ),
      );
      setSelectedId(data.vehicle.id);
    });
  }
  async function addVehicle(values: OwnerVehicleInput) {
    const body = JSON.stringify(values);
    if (carKey.current.body !== body) carKey.current = { body, id: key() };
    await perform(async () => {
      const data = await api<{ vehicle: OwnerVehicle }>(
        "/api/customer/vehicles",
        "POST",
        { ...values, clientVehicleId: carKey.current.id },
      );
      setVehicles((old) => [
        ...old
          .filter((v) => v.id !== data.vehicle.id)
          .map((v) => ({ ...v, isActive: false })),
        data.vehicle,
      ]);
      setSelectedId(data.vehicle.id);
      carKey.current = { body: "", id: "" };
      go("garage");
      setGarageDetails(true);
      setNotice(
        t(
          "Your vehicle file is ready. Choose a service when you need one.",
          "ملف سيارتك جاهز. اختر الخدمة عندما تحتاجها.",
        ),
      );
    });
  }
  async function updateVehicle(v: OwnerVehicle, values: OwnerVehicleInput) {
    await perform(async () => {
      const data = await api<{ vehicle: OwnerVehicle }>(
        "/api/customer/vehicles/" + v.id,
        "PATCH",
        { ...values, version: v.version },
      );
      setVehicles((old) =>
        old.map((car) => (car.id === v.id ? data.vehicle : car)),
      );
      setNotice(t("Vehicle details saved.", "تم حفظ بيانات السيارة."));
    });
  }
  async function removeVehicle(v: OwnerVehicle) {
    await perform(async () => {
      const data = await api<{ vehicles: OwnerVehicle[] }>(
        "/api/customer/vehicles/" + v.id,
        "DELETE",
        { version: v.version },
      );
      setVehicles(data.vehicles);
      setSelectedId(
        (data.vehicles.find((v) => v.isActive) || data.vehicles[0])?.id || "",
      );
      setNotice(
        t(
          "The vehicle was removed from your garage. Existing requests are unchanged.",
          "تمت إزالة السيارة من سياراتك. الطلبات السابقة محفوظة.",
        ),
      );
    });
  }
  async function find(next = mode, area = city) {
    const epoch = ++searchEpoch.current;
    setSearching(true);
    setSearched(false);
    setMechanics([]);
    setError("");
    try {
      const data = await api<{ mechanics: OwnerMechanic[] }>(
        "/api/customer/mechanics?mode=" +
          next +
          "&city=" +
          encodeURIComponent(area.trim()),
      );
      if (epoch === searchEpoch.current) {
        setMechanics(data.mechanics);
        setSearched(true);
      }
    } catch (e) {
      if (epoch === searchEpoch.current) report(e);
    } finally {
      if (epoch === searchEpoch.current) setSearching(false);
    }
  }
  async function resumeWorkshopDraft() {
    if (!savedWorkshop || busy || operating.current) return;
    const {draft, issuePhotoBase64} = savedWorkshop;
    const epoch = loadEpoch.current;
    const navigation = searchEpoch.current;
    try {
      await perform(async () => {
        const restoredPage = await restoreWorkshopDraft(
          draft,
          () => epoch === loadEpoch.current && navigation === searchEpoch.current,
          issuePhotoBase64,
        );
        if (restoredPage) go(restoredPage);
      });
    } catch (error) {
      report(error);
    }
  }
  function beginService(previous?: OwnerRequest) {
    setResumedDirectory(false);
    recoveredSubmissionKey.current = undefined;
    requestKey.current = {body: "", id: ""};
    setAssessmentHandoff(undefined);
    setHandoff(null);
    setSelectedWorkshop(undefined);
    setModeReady(!!previous);
    if (!vehicle) {
      go("garage");
      return;
    }
    setServiceVehicleId(
      vehicles.find((v) => v.id === previous?.vehicleId)?.id || vehicle.id,
    );
    if (previous) {
      setMode(previous.mode);
      setBooking({
        title: previous.title,
        description: previous.description || "",
        phone: previous.contactNumber || account.phoneNumber || "",
        address: previous.address || "",
      });
    } else {
      setMode("WORKSHOP");
      setBooking({ ...initialBooking, phone: account.phoneNumber || "" });
    }
    go("modes");
  }
  function confirmServiceVehicle() {
    if (busy || !vehicleToConfirm) return;
    setServiceVehicleId(vehicleToConfirm.id);
    go("mechanics");
    void find(mode);
  }
  async function openProfile(p: OwnerMechanic, journey?: WorkshopProfileRoute) {
    try {
      await perform(async () => {
        const data = await api<{ mechanic: OwnerMechanic }>(
          "/api/customer/mechanics/" + p.userId + "?mode=" + mode,
        );
        setProfessional(
          preview && mode === "WORKSHOP"
            ? { ...data.mechanic, ...p }
            : data.mechanic,
        );
        setProfileRoute(journey);
        go("profile");
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : message(e));
    }
  }
  function review() {
    if (!serviceVehicle || !professional) {
      setError(
        t(
          "Choose your vehicle and mechanic first.",
          "اختَر السيارة والميكانيكي أولًا.",
        ),
      );
      return;
    }
    if (
      booking.title.trim().length < 3 ||
      booking.description.trim().length < 5 ||
      !/^\+?[\d\s()-]{8,30}$/.test(booking.phone.trim()) ||
      (mode === "ON_SITE" && booking.address.trim().length < 3)
    ) {
      setError(
        t(
          "Complete the title, problem description, valid phone and visit address when required.",
          "أكمل عنوان الطلب ووصف المشكلة ورقم تواصل صحيح، وعنوان الزيارة عند الحاجة.",
        ),
      );
      return;
    }
    go("review");
  }
  async function send() {
    if (!serviceVehicle || !professional) return;
    if(assessmentHandoff&&assessmentHandoff.vehicleId!==serviceVehicle.id){
      setError(t("Choose the vehicle from the shared Intelligence assessment.","اختر المركبة المرتبطة بتقييم موتكسا المشترك."));
      return;
    }
    const values = {
        ...(assessmentHandoff?{intelligenceHandoffId:assessmentHandoff.id}:{}),
        mechanicId: professional.userId,
        vehicleId: serviceVehicle.id,
        vehicle: vehicleName(serviceVehicle),
        mode,
        title: booking.title.trim(),
        description: booking.description.trim(),
        contactNumber: booking.phone.trim(),
        ...(handoff?.outcome === mode && handoff.vehicleId === serviceVehicle.id ? {consultationSourceId:handoff.id} : {}),
        address: mode === "ON_SITE" ? booking.address.trim() : "",
        ...(mode === "WORKSHOP"
          ? {
              preferredVisitAt: booking.preferredVisitAt,
              issuePhotoBase64: booking.issuePhotoBase64,
            }
          : {}),
      },
      body = JSON.stringify(values);
    if (requestKey.current.body !== body)
      requestKey.current = {body, id: recoveredSubmissionKey.current || key()};
    try {
      await perform(async () => {
        if (ownerId && draftSnapshot) {
          pendingWorkshopDraft.current = {owner: ownerId, draft: {...draftSnapshot, submissionKey: requestKey.current.id}};
          // Keep the same request key if the app closes before the server response arrives.
          await workshopDraftStore.write(ownerId, pendingWorkshopDraft.current.draft).catch(() => {});
        }
        const data = await api<{ request: OwnerRequest }>(
          "/api/service-requests",
          "POST",
          { ...values, clientRequestId: requestKey.current.id },
        );
        setRequests((old) => [
          data.request,
          ...old.filter((r) => r.id !== data.request.id),
        ]);
        setLastSent(data.request);
        if (ownerId && draftSnapshot) {
          pendingWorkshopDraft.current = null;
          setSavedWorkshop(undefined);
          queuedWorkshopDraft.current = "";
          void workshopDraftStore.clear(ownerId).catch(() => {});
        }
        recoveredSubmissionKey.current = undefined;
        setHandoff(null);
        setAssessmentHandoff(undefined);
        requestKey.current = { body: "", id: "" };
        setBooking({ ...initialBooking, phone: account.phoneNumber || "" });
        go("submitted");
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : message(e));
    }
  }
  async function previewAcceptance(r: OwnerRequest) {
    if (!preview) return;
    try {
      await perform(async () => {
        const data = await api<{ request: OwnerRequest }>(
          "/preview/accept/" + r.id,
          "POST",
          {},
        );
        setRequests((old) =>
          old.map((item) => (item.id === r.id ? data.request : item)),
        );
      });
    } catch (e) {
      report(e);
    }
  }
  async function cancel(r: OwnerRequest) {
    try {
      await perform(async () => {
        const data = await api<{ request: OwnerRequest }>(
          "/api/service-requests/" + r.id + "/cancel",
          "POST",
          { version: r.version },
        );
        setRequests((old) =>
          old.map((v) => (v.id === r.id ? data.request : v)),
        );
        setCancelId("");
      });
    } catch (e) {
      setCancelId("");
      setError(e instanceof Error ? e.message : message(e));
    }
  }
  const back = () =>
    go(
      page === "online-consultation" ? onlineReturn
        : page === "mobile-booking" ? "modes"
        : page === "mobile-detail" ? mobileDetailReturn
        : page === "review"
        ? "request"
        : page === "request"
          ? "profile"
          : page === "profile"
            ? "mechanics"
            : page === "mechanics" || page === "vehicle-photo"
              ? "vehicle"
              : page === "vehicle"
                ? "problem"
                : page === "problem"
                  ? "modes"
                  : page === "submitted" ||
                      page === "workshop-drive" ||
                      page === "workshop-ready"
                    ? "requests"
                    : "home",
    );
  const headerPages = [
    "modes",
    "problem",
    "vehicle",
    "vehicle-photo",
    "mechanics",
    "profile",
    "request",
    "review",
    "preview-map",
    "workshop-drive",
  ];
  const needsVehicle =
    ["mechanics", "profile", "request", "review", "vehicle-photo"].includes(
      page,
    ) && !serviceVehicle;
  const roadStep = loaded && !authError ? bookingSteps[page] : undefined;
  const activeRequest =
    page === "submitted"
      ? lastSent
      : page === "workshop-drive"
        ? driveRequest
        : null;
  const workshopDirectory = page === "mechanics" && mode === "WORKSHOP";
  const journeyContext = roadStep || page === "workshop-drive";
  const confirmedVehicle =
    roadStep && roadStep >= 3 && serviceVehicle
      ? vehicleName(serviceVehicle)
      : undefined;
  const pinnedAction =
    !loaded || authError ? null : page === "submitted" && lastSent ? (
      <MechanicButton
        arrow
        label={t("Track my request", "متابعة طلبي")}
        onPress={() => go("requests")}
        disabled={busy}
      />
    ) : page === "vehicle" && vehicleToConfirm ? (
      <OwnerServiceVehicleCTA busy={busy} onConfirm={confirmServiceVehicle} />
    ) : page === "review" &&
      mode === "WORKSHOP" &&
      serviceVehicle &&
      professional ? (
      <MechanicButton
        tone="copper"
        arrow
        label={t("Send service request", "إرسال طلب الخدمة")}
        busy={busy}
        onPress={() => void send()}
      />
    ) : page === "profile" &&
      mode === "WORKSHOP" &&
      serviceVehicle &&
      professional ? (
      <MechanicButton
        tone="copper"
        arrow
        label={t("Book a visit", "احجزي زيارة")}
        disabled={busy}
        onPress={() => go("request")}
      />
    ) : null;
  const activeTab =
    page === "workshop-drive"
      ? "requests"
      : ["home", "garage", "requests", "account"].includes(page)
        ? page
        : "home";
  const displayError =
    error === "SESSION_EXPIRED"
      ? t(
          "Your session expired. Sign in to continue.",
          "انتهت جلستك. سجّل الدخول للمتابعة.",
        )
      : error === "OWNER_ACCOUNT_REQUIRED"
        ? t(
            "Sign in with a car owner account.",
            "سجّل الدخول بحساب مالك مركبة.",
          )
        : error === "LOAD_FAILED"
          ? t(
              "Could not load your saved journey. Try again.",
              "تعذر تحميل بيانات رحلتك المحفوظة. حاول مجددًا.",
            )
          : error;
  const progress = (
    <>
      {roadStep && <StepRoad step={roadStep} embedded />}
      {journeyContext && (
        <SummaryChip
          compact={workshopDirectory}
          problem={activeRequest?.title || booking.title.trim()}
          vehicle={activeRequest?.vehicle || confirmedVehicle}
          service={
            activeRequest
              ? modeLabel(activeRequest.mode)
              : modeReady || (roadStep && roadStep > 1)
                ? modeLabel(mode)
                : undefined
          }
          workshop={
            !workshopDirectory &&
            mode === "WORKSHOP" &&
            roadStep &&
            roadStep >= 3
              ? selectedWorkshop?.workshopName ||
                professional?.workshopName ||
                undefined
              : undefined
          }
        />
      )}
    </>
  );
  const actionFooter = (action: React.ReactNode) => (
    <View testID="journey-pinned-action">{action}</View>
  );
  if (loaded && !authError) {
    if (page === "intelligence")
      return <SpatialWorkshopShell onBack={back} label="" contained hideHeader maxContentWidth={1440}>
        <IntelligenceWorkspace onBack={back} vehicles={vehicles} activeVehicleId={selectedId} ownerName={account.fullName}
          onGarage={() => go("garage")} onService={followIntelligence}/>
      </SpatialWorkshopShell>;
    if (page === "online-consultation")
      return (
        <SpatialWorkshopShell onBack={back} label="" contained>
          <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}>
            <ScrollView ref={consultationScroll} style={{flex:1}} keyboardShouldPersistTaps="handled"
              contentContainerStyle={{padding:16,paddingBottom:insets.bottom+24}}>
              <OnlineConsultationWorkspace key={onlineId} initialId={onlineId} vehicles={vehicles}
                assessment={onlineAssessment} serviceSeed={onlineSeed}
                onAssessmentUsed={()=>{setOnlineAssessment(undefined);setOnlineSeed(undefined);}}
                onCommunityNavigate={()=>consultationScroll.current?.scrollTo({y:0,animated:false})}
                onGarage={() => go("garage")} onHandoff={followConsultation} onHistoryChange={() => void load()} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SpatialWorkshopShell>
      );
    if (page === "mobile-booking" || page === "mobile-detail")
      return (
        <SpatialWorkshopShell onBack={back} label="" contained>
          <ScrollView key={page} ref={mobileScroll} style={{flex:1}} keyboardShouldPersistTaps="handled"
            contentContainerStyle={{padding:16,paddingBottom:insets.bottom+24}}>
          {page === "mobile-booking" ? (
            <MobileMechanicBooking vehicles={vehicles} activeVehicleId={intelligenceVehicleId||selectedId} assessment={assessmentHandoff} serviceSeed={intelligenceSeed} handoff={handoff?.outcome==="ON_SITE"?handoff:undefined}
              onVehicle={(car) => {
                setVehicles((current) => [...current.filter((item) => item.id !== car.id).map((item) => ({...item,isActive:false})),car]);
                setSelectedId(car.id);
              }}
              onOpen={(id) => {setHandoff(null);setAssessmentHandoff(undefined);openMobileRequest(id, "modes");}}
              onStageChange={() => mobileScroll.current?.scrollTo({y:0,animated:false})}
              onExit={() => go("modes")} />
          ) : (
            <MobileServiceDetail key={mobileRequestId} id={mobileRequestId}
              onChange={() => void load()} onNew={() => go("mobile-booking")} onExit={() => go("requests")} />
          )}
          </ScrollView>
        </SpatialWorkshopShell>
      );
    if (page === "modes")
      return (
        <SpatialWorkshopShell
          overlay
          onBack={back}
          onLogoLongPress={openShowcase}
          label=""
        >
          {showcaseActive && (
            <View
              style={{
                position: "absolute",
                top: 66,
                left: 16,
                right: 16,
                zIndex: 8,
              }}
            >
              <OwnerShowcasePlayer
                focused={focused}
                onStage={playShowcaseStage}
                onExit={() => setShowcaseActive(false)}
              />
            </View>
          )}
          <SpatialService
            mode={mode}
            ready={modeReady}
            action={
              modeReady && (vehicle || (!preview && ["ON_SITE","ONLINE"].includes(mode))) ? (
                <MechanicButton
                  tone="copper"
                  arrow
                  label={t("Continue", "متابعة")}
                  onPress={() => {
                    setHandoff(null);
                    if (!preview && mode === "ONLINE") openOnlineConsultation("", "modes");
                    else go(!preview && mode === "ON_SITE" ? "mobile-booking" : "problem");
                  }}
                />
              ) : undefined
            }
            paused={paused || !focused}
            onSelect={(value) => {
              setMode(value);
              setModeReady(true);
            }}
          />
        </SpatialWorkshopShell>
      );
    if (page === "problem")
      return (
        <SpatialWorkshopShell
          onBack={back}
          label={modeLabel(mode)}
          footer={actionFooter(
            <MechanicButton
              tone="copper"
              arrow
              disabled={!booking.title.trim()}
              label={t("Continue to your car", "المتابعة لاختيار السيارة")}
              onPress={() => go("vehicle")}
            />,
          )}
        >
          <SpatialProblem
            value={booking.title}
            notes={booking.description}
            onNotes={(description) =>
              setBooking((current) => ({ ...current, description }))
            }
            onSelect={(title) =>
              setBooking((current) => ({ ...current, title }))
            }
          />
        </SpatialWorkshopShell>
      );
    if ((page === "vehicle" || page === "vehicle-photo") && vehicleToConfirm)
      return (
        <SpatialWorkshopShell
          onBack={back}
          label={modeLabel(mode)}
          footer={actionFooter(pinnedAction)}
        >
          <SpatialVehicle
            vehicle={vehicleToConfirm}
            vehicles={vehicles}
            busy={busy}
            onChoose={(car) => setServiceVehicleId(car.id)}
            onEditPhoto={() => {
              setServiceVehicleId(vehicleToConfirm.id);
              go("vehicle-photo");
            }}
          />
<MechanicButton tone="copper" label={t("Manage my vehicles", "إدارة سياراتي")} onPress={()=>go("garage")} />

{page === "vehicle-photo" && serviceVehicle && (<SpatialVehiclePhotoSheet key={serviceVehicle.id} vehicle={serviceVehicle} busy={busy} onClose={()=>go("vehicle")} onSave={async(values)=>{await updateVehicle(serviceVehicle,values);}} />)}
        </SpatialWorkshopShell>
      );
    if (page === "workshop-ready" && driveRequest)
      return (
        <SpatialWorkshopShell
          contained
          onBack={back}
          label=""
          footer={actionFooter(
            <MechanicButton
              arrow
              tone="copper"
              label={t("Route to workshop", "الطريق إلى الورشة")}
              onPress={() => go("workshop-drive")}
            />,
          )}
        >
          <SpatialReception
            key={driveRequest.id}
            request={driveRequest}
            preview={preview}
          />
        </SpatialWorkshopShell>
      );
    if (
      (page === "workshop-drive" && driveRequest) ||
      (preview && page === "preview-map")
    ) {
      const entry = driveRequest;
      const context = entry
        ? [entry.vehicle, entry.title].filter(Boolean).join(" · ")
        : undefined;
      return (
        <SpatialWorkshopShell overlay onBack={back} label="">
          {preview ? (
            <WorkshopJourneyPreview
              spatial
              initialOpen
              workshopId={entry?.mechanicId}
              workshopName={
                previewWorkshops(m.ar).find(
                  (item) => item.userId === entry?.mechanicId,
                )?.workshopName || undefined
              }
              context={context}
              contactName={entry?.mechanic.fullName}
              workshopPhoto={
                previewWorkshops(m.ar).find(
                  (item) => item.userId === entry?.mechanicId,
                )?.workshopPhoto
              }
            />
          ) : (
            entry && (
              <WorkshopJourney
                spatial
                initialOpen
                requestId={entry.id}
                contactName={entry.mechanic.fullName}
                context={context}
                workshopPhoto={
                  professional?.userId === entry.mechanicId
                    ? professional?.workshopPhoto
                    : undefined
                }
                serviceStatus={
                  requests.find((r) => r.id === entry.id)?.status ||
                  entry.status
                }
              />
            )
          )}
        </SpatialWorkshopShell>
      );
    }
    if (page === "submitted" && lastSent?.mode === "WORKSHOP") {
      const request =
        requests.find((item) => item.id === lastSent.id) || lastSent;
      return (
        <SpatialWorkshopShell
          contained
          onBack={back}
          label=""
          footer={actionFooter(
            request.status === "ACCEPTED" ? (
              <MechanicButton
                arrow
                tone="copper"
                label={t("Route to workshop", "الطريق إلى الورشة")}
                onPress={() => {
                  setDriveRequest(request);
                  go("workshop-drive");
                }}
              />
            ) : (
              pinnedAction
            ),
          )}
        >
          <SpatialReception
            key={request.id}
            request={request}
            preview={preview}
          />
        </SpatialWorkshopShell>
      );
    }
  }
  if (
    loaded &&
    !authError &&
    mode === "WORKSHOP" &&
    serviceVehicle &&
    professional &&
    ["profile", "request", "review"].includes(page)
  ) {
    const isVisitDetails = page === "request";
    const bookingPage = (
      <SpatialWorkshopShell
        overlay={page === "profile"}
        contained={isVisitDetails}
        onBack={back}
        label=""
        footer={
          isVisitDetails
            ? actionFooter(
                <VisitReviewDock
                  scheduledAt={booking.preferredVisitAt}
                  busy={busy}
                  error={displayError || ""}
                  onReview={() => {
                    Keyboard.dismiss();
                    review();
                  }}
                />,
              )
            : pinnedAction
              ? actionFooter(pinnedAction)
              : undefined
        }
      >
        <ScrollView
          key={page}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingTop:
              page === "profile" ? 0 : isVisitDetails ? 6 : insets.top + 86,
            paddingHorizontal: page === "profile" ? 0 : 19,
            paddingBottom: isVisitDetails
              ? 12
              : insets.bottom + (pinnedAction ? 100 : 25),
            gap: 12,
          }}
        >
          {!isVisitDetails && !!displayError && (
            <JourneyState kind="error" title={displayError} />
          )}
          {page === "profile" ? (
            <SpatialWorkshopProfile
              key={professional.userId}
              workshop={professional}
              preview={preview}
              journey={profileRoute}
            />
          ) : (
            <SpatialBooking
              vehicle={serviceVehicle}
              mechanic={professional}
              journey={profileRoute}
              values={booking}
              onChange={setBooking}
              busy={busy}
              review={page === "review"}
              onEdit={() => go("request")}
            />
          )}
        </ScrollView>
      </SpatialWorkshopShell>
    );
    return isVisitDetails && Platform.OS === "ios" ? (
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {bookingPage}
      </KeyboardAvoidingView>
    ) : (
      bookingPage
    );
  }
  if (workshopDirectory && loaded && !authError && serviceVehicle) {
    return (
      <SpatialWorkshopShell
        overlay
        onBack={back}
        label={t("Workshops", "الورش")}
      >
        <WorkshopVisitDirectory
          items={workshopItems}
          preview={preview}
          searching={searching}
          searched={searched}
          busy={busy}
          searchError={displayError}
          onRetry={() => void find()}
          selectedWorkshop={selectedWorkshop}
          resumeWithoutLocationPrompt={resumedDirectory}
          onSelection={setSelectedWorkshop}
          onOpen={(item, journey) => void openProfile(item, journey)}
        />
      </SpatialWorkshopShell>
    );
  }

  return (
    <OwnerWorkspacePage
      pinnedAction={pinnedAction}
      progress={progress}
      onLogoLongPress={openShowcase}
      headerBack={page === "garage" ? () => go("home") : headerPages.includes(page) ? back : undefined}
      headerBackDisabled={busy}
      scrollKey={page}
      title=""
      presentation="workspace"
      refreshing={loading}
      onRefresh={() => void load()}
      backdrop={
        <CustomerRoadBackdrop
          paused={
            paused ||
            !focused ||
            ["garage", "request", "review", "account"].includes(page)
          }
        />
      }
      contentOverlay={
        expanded ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("Close service menu", "إغلاق قائمة الخدمات")}
            onPress={() => setExpanded(false)}
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 20,
              backgroundColor: m.dark ? "#100A07B5" : "#EADAC48A",
            }}
          />
        ) : undefined
      }
      footer={
        loaded && !authError ? (
          <>
            {page === "home" && expanded && (
              <CustomerServiceDock
                expanded={expanded}
                onToggle={() => {
                  if (!busy) setExpanded((v) => !v);
                }}
                onMechanic={() => {
                  if (!busy) beginService();
                }}
                onSoon={openOwnerService}
              />
            )}
            {showcaseActive && (
              <OwnerShowcasePlayer
                focused={focused}
                onStage={playShowcaseStage}
                onExit={() => setShowcaseActive(false)}
              />
            )}
            <View testID="owner-navigation">
              <FloatingRoleTabs
                selected={activeTab}
                onSelect={(v) => {
                  if (!busy) go(v as Page);
                }}
                items={[
                  {
                    key: "home",
                    icon: "home-outline",
                    label: t("Home", "الرئيسية"),
                  },
                  {
                    key: "garage",
                    icon: "car-sport-outline",
                    label: t("My cars", "سياراتي"),
                  },
                  {
                    key: "requests",
                    icon: "navigate-outline",
                    label: t("My requests", "طلباتي"),
                  },
                  {
                    key: "account",
                    icon: "person-outline",
                    label: t("Account", "حسابي"),
                  },
                ]}
              />
            </View>
          </>
        ) : undefined
      }
    >
      {preview && !headerPages.includes(page) && (
        <OwnerPreviewNavigator
          current={page === "garage" && !vehicles.length ? "first-car" : page}
          onSelect={(v) => void previewStep(v).catch(report)}
        />
      )}
      {loaded &&
        !authError &&
        page !== "home" &&
        !headerPages.includes(page) &&
        !["garage", "requests", "account"].includes(page) && (
          <View
            style={{
              paddingTop: 13,
              flexDirection: m.row,
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <OwnerIconButton
              disabled={busy}
              icon={m.ar ? "arrow-forward" : "arrow-back"}
              label={t("Back", "رجوع")}
              onPress={back}
            />
            <Text style={{ fontSize: 9, letterSpacing: 1.5, color: m.muted }}>
              MOTEXA / SERVICE
            </Text>
          </View>
        )}
      {!!displayError && loaded && !authError && (
        <View style={{ paddingVertical: 10 }}>
          <JourneyState
            kind="error"
            title={displayError}
            action={
              page === "mechanics" && !searching && !busy
                ? {
                    label: t("Retry the search", "إعادة البحث"),
                    onPress: () => void find(),
                  }
                : undefined
            }
          />
        </View>
      )}
      {!!notice && (
        <View style={{ paddingTop: 13 }}>
          <MechanicNote>{notice}</MechanicNote>
        </View>
      )}
      {authError ? (
        <View style={{ gap: 19, paddingVertical: 30 }}>
          <Ionicons name="lock-closed-outline" size={32} color={m.bronze} />
          <MechanicButton
            label={t("Sign in", "تسجيل الدخول")}
            onPress={() =>
              router.replace({
                pathname: "/auth/login",
                params: { selectedRole: "customer" },
              })
            }
          />
        </View>
      ) : !loaded ? (
        <View style={{ gap: 22, paddingVertical: 40 }}>
          {loading ? (
            <OwnerLoading />
          ) : (
            <JourneyState
              kind="error"
              title={
                displayError ||
                t("Could not load your journey", "تعذّر تحميل رحلتك")
              }
              action={{
                label: t("Try again", "إعادة المحاولة"),
                onPress: () => void load(),
              }}
            />
          )}
        </View>
      ) : (
        <BookingRoadProvided.Provider value={!!roadStep}>
          <CustomerJourneyMotion key={page}>
            {page === "home" && (
              <OwnerHome
                onVehicleDetails={() => {
                  go("garage");
                  setGarageDetails(true);
                }}
                vehicles={vehicles}
                busy={busy}
                onSelectVehicle={selectVehicle}
                onService={openOwnerService}
                onIntelligence={preview ? undefined : () => openOwnerService("ai")}
                name={account.fullName}
                vehicle={vehicle}
                requests={requests}
                paused={paused || !focused}
                onToggleMotion={() => setPaused((v) => !v)}
                onMechanic={() => beginService()}
                onResumeWorkshop={savedWorkshop && vehicles.some(car => car.id === savedWorkshop.draft.vehicleId) ? () => void resumeWorkshopDraft() : undefined}
                onServices={() => (vehicle ? setExpanded(true) : go("garage"))}
                onGarage={() => go("garage")}
                onRequests={() => go("requests")}
              />
            )}
            {page === "garage" && (
              <OwnerGarage
                initialDetails={garageDetails}
                key={"garage-" + garageEntry}
                vehicles={vehicles}
                requests={requests}
                selected={vehicle}
                busy={busy}
                paused={paused || !focused}
                onSelect={selectVehicle}
                onAdd={addVehicle}
                onUpdate={updateVehicle}
                onRemove={removeVehicle}
                onUse={() => beginService()}
                onRequests={(v) => {
                  go("requests");
                  setRequestVehicle({ id: v.id, name: vehicleName(v) });
                }}
              />
            )}
            {page === "vehicle-photo" && serviceVehicle && (
              <OwnerServiceVehiclePhoto
                key={serviceVehicle.id}
                vehicle={serviceVehicle}
                busy={busy}
                onBack={() => go("vehicle")}
                onSave={async (values) => {
                  await updateVehicle(serviceVehicle, values);
                  go("vehicle");
                }}
              />
            )}
            {(needsVehicle || (page === "vehicle" && !vehicleToConfirm)) && (
              <JourneyState
                kind="empty"
                title={t(
                  "Choose a saved vehicle to continue",
                  "اختر سيارة محفوظة للمتابعة",
                )}
                action={{
                  label: vehicleToConfirm
                    ? t(
                        "Return to vehicle confirmation",
                        "العودة لتأكيد السيارة",
                      )
                    : t("Open my cars", "فتح سياراتي"),
                  onPress: () => go(vehicleToConfirm ? "vehicle" : "garage"),
                }}
              />
            )}
            {page === "mechanics" && serviceVehicle && mode !== "WORKSHOP" && (
              <OwnerMechanicDirectory
                mode={mode}
                city={city}
                vehicle={vehicleName(serviceVehicle)}
                requests={requests}
                onTrack={() => go("requests")}
                onArea={(area) => {
                  setCity(area);
                  void find(mode, area);
                }}
                items={mechanics}
                searching={searching}
                searched={searched}
                busy={busy}
                onChangeMode={() => go("modes")}
                onOpen={(p) => void openProfile(p)}
              />
            )}
            {page === "profile" &&
              serviceVehicle &&
              professional &&
              (mode === "WORKSHOP" ? (
                <WorkshopProfile
                  key={professional.userId}
                  workshop={professional}
                  preview={preview}
                  journey={profileRoute}
                  paused={paused || !focused}
                />
              ) : (
                <OwnerMechanicProfile
                  mechanic={professional}
                  mode={mode}
                  busy={busy}
                  onRequest={() => go("request")}
                />
              ))}
            {(page === "request" || page === "review") &&
              serviceVehicle &&
              professional && (
                <OwnerBooking
                  paused={paused || !focused}
                  vehicle={serviceVehicle}
                  mechanic={professional}
                  mode={mode}
                  values={booking}
                  onChange={setBooking}
                  busy={busy}
                  onReview={review}
                  onSend={() => void send()}
                  review={page === "review"}
                  externalSend={mode === "WORKSHOP"}
                  onEdit={() => go("request")}
                />
              )}
            {page === "submitted" && lastSent && (
              <OwnerRequestSent request={lastSent} />
            )}
            {page === "requests" && (
              <>
                {requestVehicle && (
                  <View
                    style={{
                      gap: 10,
                      paddingTop: 16,
                      paddingBottom: 9,
                      borderBottomWidth: 1,
                      borderColor: m.border,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        lineHeight: 24,
                        color: m.bronze,
                        textAlign: m.align,
                      }}
                    >
                      {t("REQUESTS FOR THIS CAR", "طلبات هذه السيارة")}
                    </Text>
                    <Text
                      style={{
                        fontSize: 20,
                        lineHeight: 32,
                        fontWeight: "600",
                        color: m.ink,
                        textAlign: m.align,
                      }}
                    >
                      {requestVehicle.name}
                    </Text>
                    <MechanicButton
                      secondary
                      label={t(
                        "Show requests for all cars",
                        "عرض طلبات كل السيارات",
                      )}
                      onPress={() => setRequestVehicle(null)}
                      disabled={busy}
                    />
                  </View>
                )}
                {!preview && !requestVehicle && <CustomerServiceInbox />}
                {!preview && !requestVehicle && <MobileServiceUpdate onOpen={openMobileRequest} />}
                {!preview && !requestVehicle && <MechanicButton secondary
                  label={t("Online consultations", "الاستشارات الأونلاين")} onPress={() => openOnlineConsultation()} />}
                <CustomerRequests vehicles={vehicles}
                  onPreviewAccept={
                    preview
                      ? (request) => void previewAcceptance(request)
                      : undefined
                  }
                  key={requestVehicle?.id || "all"}
                  initialGroup={
                    requestVehicle &&
                    !requests.some(
                      (r) =>
                        r.vehicleId === requestVehicle.id &&
                        ["NEW", "ACCEPTED", "IN_PROGRESS"].includes(r.status),
                    )
                      ? "past"
                      : "active"
                  }
                  onConsultation={(id) => openOnlineConsultation(id)}
                  onMobileRequest={(request) => openMobileRequest(request.id)}
                  onWorkshopDrive={(request) => {
                    setDriveRequest(request);
                    go(
                      request.status === "ACCEPTED"
                        ? "workshop-ready"
                        : "workshop-drive",
                    );
                  }}
                  paused={paused || !focused}
                  requests={
                    requestVehicle
                      ? requests.filter(
                          (r) => r.vehicleId === requestVehicle.id,
                        )
                      : requests
                  }
                  loading={loading}
                  busy={busy}
                  cancelId={cancelId}
                  onRefresh={() => void load()}
                  onFind={beginService}
                  onAskCancel={setCancelId}
                  onKeep={() => setCancelId("")}
                  onCancel={(r) => void cancel(r)}
                />
              </>
            )}
            {page === "account" && (
              <CustomerAccount
                vehicle={vehicle}
                name={account.fullName}
                email={account.email}
                phone={account.phoneNumber || ""}
                vehicleCount={vehicles.length}
                requestCount={requests.length}
                onGarage={() => go("garage")}
                onRequests={() => go("requests")}
                onSave={async (fullName, phoneNumber) => {
                  await perform(async () => {
                    const data = await api<{ account: OwnerAccount }>(
                      "/api/customer/account",
                      "PATCH",
                      { fullName, phoneNumber },
                    );
                    setAccount(data.account);
                    setBooking((old) => ({ ...old, phone: phoneNumber }));
                  });
                }}
                onSignOut={() => {
                  if (preview) {
                    go("home");
                    return;
                  }
                  void Store.deleteItemAsync("motexa_access_token")
                    .then(() => router.replace("/choose-role"))
                    .catch(report);
                }}
              />
            )}
            {page === "soon" && (
              <OwnerServicePortal
                service={soonKey}
                onBack={() => go("home")}
                onMechanic={() => beginService()}

              />
            )}
          </CustomerJourneyMotion>
        </BookingRoadProvided.Provider>
      )}
    </OwnerWorkspacePage>
  );
}
