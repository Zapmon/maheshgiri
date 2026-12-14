export type ProjectCategory = 'all' | 'ios' | 'sdks' | 'flutter';

export type AppDomainCluster =
  | 'all'
  | 'commerce'
  | 'on-demand'
  | 'social'
  | 'enterprise';

export type SkillDomain =
  | 'all'
  | 'ios'
  | 'flutter'
  | 'architecture'
  | 'frameworks'
  | 'quality';

export interface AppDomain {
  id: string;
  title: string;
  examples: string;
  cluster: Exclude<AppDomainCluster, 'all'>;
  clusterLabel: string;
}

export interface ProfileInfo {
  name: string;
  role: string;
  headline: string;
  subheadline: string;
  summary: string;
  location: string;
  email: string;
  linkedinUrl: string;
  linkedinLabel: string;
  githubUrl: string;
  githubLabel: string;
  profilePhotoUrl: string;
  ogImageRelativePath: string;
  resumeRelativePath: string;
  resumeFileName: string;
}

export interface LiveAppItem {
  id: string;
  appStoreId: string;
  name: string;
  tagline: string;
  category: string;
  platform: string;
  version: string;
  metricLabel: string;
  metricValue: string;
  description: string;
  highlights: string[];
  appStoreUrl: string;
  iconRelativePath: string;
  accentBg: string;
}

export interface ProofMetric {
  value: string;
  label: string;
  detail: string;
}

export interface CaseStudy {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<ProjectCategory, 'all'>;
  categoryLabel: string;
  timeframe: string;
  impactMetric: string;
  summary: string;
  challenge: string;
  architecture: string[];
  outcomes: string[];
  stack: string[];
  codeTitle: string;
  codeLanguage: string;
  codeSnippet: string;
  visualType: 'performance' | 'payments' | 'voip' | 'flutter';
  featured?: boolean;
}

export interface ExperienceItem {
  id: string;
  role: string;
  company: string;
  period: string;
  location: string;
  highlight: string;
  responsibilities: string[];
  technologies: string[];
}

export interface EducationItem {
  id: string;
  degree: string;
  institution: string;
  period: string;
}

export interface SkillGroup {
  id: string;
  title: string;
  domain: Exclude<SkillDomain, 'all'>;
  skills: string[];
}

export const PROFILE: ProfileInfo = {
  name: 'Mahesh Giri',
  role: 'Senior iOS & Flutter Developer',
  headline: 'Building fast, resilient iOS and Flutter apps for the App Store.',
  subheadline:
    '6+ years crafting native Swift, SwiftUI, and UIKit applications alongside Flutter, Core Bluetooth (BLE), real-time signal visualization, and IoT Smart Home & Alexa Skills integrations—engineered for smooth concurrency and reliable releases.',
  summary:
    'Senior iOS Developer with 6+ years of experience building and maintaining mobile applications using Swift, SwiftUI, and UIKit. Hands-on with Core Bluetooth (BLE), real-time signal visualization, Swift Concurrency, GCD, Combine, ARC, Core Data, Keychain, REST APIs, Firebase/cloud services, automated testing, performance profiling, and App Store releases—plus ~1 year of Flutter (Dart, GetX) and IoT Smart Home, Smart Office, and Amazon Alexa Skills integration.',
  location: 'Mohali, Punjab, India',
  email: 'maheshgiri700@gmail.com',
  linkedinUrl: 'https://www.linkedin.com/in/mahesh-g-181a802a0',
  linkedinLabel: 'linkedin.com/in/mahesh-g-181a802a0',
  githubUrl: 'https://github.com/zapmon',
  githubLabel: 'github.com/zapmon',
  profilePhotoUrl: '/src/assets/images/developer_profile_portrait_1796841110423.jpg',
  ogImageRelativePath: 'og-share-card.jpg',
  resumeRelativePath: 'assets/aistudio/Mahesh_Giri_Senior_iOS_Developer_Resume_Updated_b7f8d1ca.pdf',
  resumeFileName: 'Mahesh_Giri_Senior_iOS_Developer_Resume.pdf',
};

export const PROOF_METRICS: ProofMetric[] = [
  {
    value: '6+ yrs',
    label: 'Native iOS Engineering',
    detail: 'Swift, SwiftUI, UIKit & Xcode since Jan 2020',
  },
  {
    value: '7 Live',
    label: 'Apps on Apple App Store',
    detail: 'ZenCabs, jiPBX VoIP, jiSECURE SmartHome & SmartOffice, Homeland, Amartex & Tryfineline',
  },
  {
    value: '25%',
    label: 'Faster App Load Time',
    detail: 'Measured via Instruments & concurrency tuning',
  },
  {
    value: '16',
    label: 'App Domains Shipped',
    detail: 'FinTech, E-commerce, Mobility, VoIP & IoT',
  },
];

export const LIVE_APP_STORE_APPS: LiveAppItem[] = [
  {
    id: 'zencabs',
    appStoreId: '6756565855',
    name: 'ZenCabs',
    tagline: 'Modern cab booking & airport transfers',
    category: 'Travel & Mobility',
    platform: 'iOS · Live',
    version: 'v1.4',
    metricLabel: 'App Store Rating',
    metricValue: '5.0 ★',
    description:
      'On-demand taxi and city ride booking experience built for reliable daily commuting, airport transfers, live trip tracking, and smooth fare checkout.',
    highlights: ['Live Ride Tracking', 'Booking Flows', 'Push Notifications', 'Payment Integration'],
    appStoreUrl: 'https://apps.apple.com/us/app/zencabs/id6756565855',
    iconRelativePath: 'assets/apps/zencabs.jpg',
    accentBg: 'from-sky-500/15 to-blue-600/10',
  },
  {
    id: 'tryfineline',
    appStoreId: '6760689793',
    name: 'Tryfineline',
    tagline: 'Risk-free fineline tattoo exploration',
    category: 'Lifestyle & Media',
    platform: 'iOS · Live',
    version: 'v1.0',
    metricLabel: 'Release Storefront',
    metricValue: 'iOS App Store',
    description:
      'Creative lifestyle iOS app built alongside a London-based fineline tattoo artist, enabling users to explore, customize, and preview delicate tattoo designs effortlessly.',
    highlights: ['Visual Preview UX', 'Media Handling', 'Smooth Gestures', 'Clean Swift UI'],
    appStoreUrl: 'https://apps.apple.com/in/app/tryfineline/id6760689793',
    iconRelativePath: 'assets/apps/tryfineline.jpg',
    accentBg: 'from-indigo-500/15 to-slate-500/10',
  },
  {
    id: 'homeland-group',
    appStoreId: '1487779042',
    name: 'Homeland Group',
    tagline: 'Real estate CRM & broker pipeline suite',
    category: 'Business & Real Estate',
    platform: 'iOS · Live',
    version: 'v6.0.24',
    metricLabel: 'Production Maturity',
    metricValue: '6+ Yrs Live',
    description:
      'Enterprise broker productivity and real estate lead management platform supporting project tracking, contact pipelines, opportunity nurturing, and real-time analytics.',
    highlights: ['Lead & Pipeline CRM', 'RESTful API Sync', 'Role Workflows', 'Long-Term Releases'],
    appStoreUrl: 'https://apps.apple.com/us/app/homeland-group/id1487779042',
    iconRelativePath: 'assets/apps/homeland-group.jpg',
    accentBg: 'from-blue-600/15 to-cyan-500/10',
  },
  {
    id: 'amartex',
    appStoreId: '1511308507',
    name: 'Amartex',
    tagline: 'One-stop grocery & daily essentials store',
    category: 'Shopping & Delivery',
    platform: 'iOS · Live',
    version: 'v4.0.3',
    metricLabel: 'User Reviews',
    metricValue: '61 Ratings',
    description:
      'High-catalog e-commerce and grocery delivery app delivering daily staples, household goods, and personal care items straight to customers’ doorsteps.',
    highlights: ['Catalog & Cart Engine', 'Checkout Payments', 'Order Tracking', 'Core Data Caching'],
    appStoreUrl: 'https://apps.apple.com/in/app/amartex/id1511308507',
    iconRelativePath: 'assets/apps/amartex.jpg',
    accentBg: 'from-teal-500/15 to-sky-500/10',
  },
  {
    id: 'jisecure-smarthome',
    appStoreId: '6743215437',
    name: 'jiSECURE SmartHome',
    tagline: 'Remote smart home & appliance automation',
    category: 'IoT & Smart Home',
    platform: 'iOS · Live',
    version: 'v3.0.2',
    metricLabel: 'App Store Rating',
    metricValue: '4.5 ★ (11)',
    description:
      'IoT-enabled smart home and office control application for managing lights, thermostats, appliances, and connected security systems remotely with voice-assisted Alexa Skills integration.',
    highlights: ['IoT Device Control', 'Smart Appliances', 'Amazon Alexa Skills', 'Remote Security'],
    appStoreUrl: 'https://apps.apple.com/in/app/jisecure-smarthome/id6743215437',
    iconRelativePath: 'assets/apps/jisecure-smarthome.jpg',
    accentBg: 'from-sky-500/15 to-cyan-500/10',
  },
  {
    id: 'jisecure-smartoffice',
    appStoreId: '6803101490',
    name: 'jiSECURE SmartOffice',
    tagline: 'Biometric hardware & workforce attendance',
    category: 'IoT & Smart Office',
    platform: 'iOS · Live',
    version: 'v1.0.6',
    metricLabel: 'Enterprise IoT',
    metricValue: 'iOS App Store',
    description:
      'All-in-one smart workforce, biometric device control, and multi-branch attendance management app with real-time hardware discovery, fingerprint enrollment, and shift tracking.',
    highlights: ['Biometric Hardware', 'Attendance & Shifts', 'Multi-Branch Sync', 'IoT Device Discovery'],
    appStoreUrl: 'https://apps.apple.com/in/app/jisecure-smartoffice/id6803101490',
    iconRelativePath: 'assets/apps/jisecure-smartoffice.jpg',
    accentBg: 'from-blue-600/15 to-indigo-500/10',
  },
  {
    id: 'jipbx-sip-voip',
    appStoreId: '6748383030',
    name: 'jiPBX - SIP VOIP Softphone',
    tagline: 'Enterprise SIP client & VoIP telephony',
    category: 'Communication & VoIP',
    platform: 'iOS · Live',
    version: 'v1.0.4',
    metricLabel: 'App Store Rating',
    metricValue: '5.0 ★',
    description:
      'Enterprise SIP softphone client for digital VoIP telephony over Wi-Fi and 4G/LTE, unifying business phone systems, CallKit/PushKit calling, and team communications on one platform.',
    highlights: ['SIP VoIP Telephony', 'CallKit & PushKit', 'Wi-Fi / 4G Calling', 'Enterprise PBX Sync'],
    appStoreUrl: 'https://apps.apple.com/in/app/jipbx-sip-voip-softphone/id6748383030',
    iconRelativePath: 'assets/apps/jipbx.jpg',
    accentBg: 'from-cyan-500/15 to-blue-600/10',
  },
];

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'concurrency-launch-optimization',
    title: 'Cold-Start & Concurrency Modernization',
    subtitle: '25% faster launch times and zero retain-cycle regressions across production iOS builds',
    category: 'ios',
    categoryLabel: 'Native iOS',
    timeframe: 'ToXSL Technologies · 2024 – Present',
    impactMetric: '25% faster app loading & higher crash-free stability',
    summary:
      'Refactored legacy completion-handler networking and blocking main-thread initialization into structured Swift Concurrency with Instruments-backed profiling.',
    challenge:
      'Production iOS modules accumulated nested GCD callbacks, redundant startup API calls, and subtle ARC retain cycles that degraded cold-start responsiveness and memory stability on mid-tier devices.',
    architecture: [
      'Migrated asynchronous data pipelines to Swift async/await and structured TaskGroups with cancellation propagation.',
      'Audited object graphs using Xcode Instruments (Time Profiler & Leaks) to eliminate strong reference cycles across Combine subscriptions and delegates.',
      'Enforced clean MVVM boundaries with protocol-oriented repositories and deterministic XCTest unit coverage.',
    ],
    outcomes: [
      '25% reduction in average app loading time and improved runtime stability.',
      'Established reusable SwiftLint and SwiftFormat rules for junior developer mentorship.',
      'Automated regression checks through XCTest and XCUITest suites before TestFlight builds.',
    ],
    stack: ['Swift', 'SwiftUI', 'UIKit', 'Swift Concurrency', 'Combine', 'Instruments', 'XCTest'],
    codeTitle: 'DashboardBootstrapLoader.swift',
    codeLanguage: 'Swift',
    codeSnippet: `actor DashboardBootstrapLoader {
  private let session: URLSession
  private let store: CoreDataCache

  func loadInitialState() async throws -> AppSnapshot {
    async let profile = fetchProfile()
    async let config = fetchFeatureFlags()
    let (user, flags) = try await (profile, config)
    await store.persist(user: user, flags: flags)
    return AppSnapshot(user: user, flags: flags)
  }
}`,
    visualType: 'performance',
    featured: true,
  },
  {
    id: 'unified-payments-auth-sdk',
    title: 'Multi-Gateway Payments & Identity Layer',
    subtitle: 'Modular checkout and social sign-in abstraction spanning Stripe, Razorpay, PayPal, PayU & StoreKit',
    category: 'sdks',
    categoryLabel: 'Payments & SDKs',
    timeframe: 'iOS SDK Architecture · Production',
    impactMetric: '5 payment & 4 social identity providers behind one protocol',
    summary:
      'Engineered a clean SDK adapter layer unifying Apple/Google/Facebook/LinkedIn authentication and multi-region payment providers with Keychain-backed credential security.',
    challenge:
      'Integrating regional and global payment gateways alongside multiple OAuth providers often scatters third-party SDK dependencies directly into view controllers, making maintenance and testing fragile.',
    architecture: [
      'Designed provider-agnostic PaymentGateway and AuthSession protocols isolating Stripe, Razorpay, PayPal, PayU, and StoreKit.',
      'Secured tokens and session metadata in Apple Keychain with strict Codable error mapping for network and multipart requests.',
      'Built decoupled Swift Package Manager modules enabling fast preview builds and mockable checkout tests.',
    ],
    outcomes: [
      'Swappable payment rails per market without altering UI presentation flows.',
      'Unified error recovery and retry handling across Alamofire and URLSession transports.',
      'Clean onboarding flows supporting Sign in with Apple, Google, Facebook, and LinkedIn.',
    ],
    stack: ['StoreKit', 'Stripe', 'Razorpay', 'PayPal', 'PayU', 'Keychain', 'Alamofire', 'SPM'],
    codeTitle: 'PaymentCoordinator.swift',
    codeLanguage: 'Swift',
    codeSnippet: `protocol PaymentGateway {
  func authorize(order: CheckoutOrder) async throws -> PaymentReceipt
}

@MainActor
final class CheckoutViewModel: ObservableObject {
  private let gateway: PaymentGateway
  @Published private(set) var state: CheckoutState = .idle

  func submit(_ order: CheckoutOrder) async {
    state = .processing
    do {
      let receipt = try await gateway.authorize(order: order)
      state = .completed(receipt.referenceID)
    } catch {
      state = .failed(error.localizedDescription)
    }
  }
}`,
    visualType: 'payments',
  },
  {
    id: 'voip-callkit-push-engine',
    title: 'Real-Time CallKit & PushKit Engine',
    subtitle: 'Native lock-screen calling, APNs delivery, and offline-first Core Data state sync',
    category: 'ios',
    categoryLabel: 'Apple Frameworks',
    timeframe: 'Native iOS · Apple Frameworks',
    impactMetric: 'System-native incoming call UX with resilient background wakeups',
    summary:
      'Implemented Apple CallKit, PushKit, and APNs pipelines paired with Combine streams and Core Data persistence so real-time communication remains reliable even from suspended states.',
    challenge:
      'VoIP notifications require strict adherence to Apple PushKit lifecycle rules—failing to report an incoming call immediately triggers iOS termination penalties.',
    architecture: [
      'Wired PKPushRegistry delegates to report incoming calls synchronously into CXProvider before media negotiation completes.',
      'Coordinated audio session activation and call state transitions via reactive Combine publishers.',
      'Persisted call history and message payloads locally in Core Data with background context merges.',
    ],
    outcomes: [
      'Compliant PushKit-to-CallKit handoff with native lock-screen and Bluetooth routing support.',
      'Zero dropped notification payloads during foreground/background app transitions.',
      'Clean separation of signaling, persistence, and SwiftUI/UIKit call controls.',
    ],
    stack: ['CallKit', 'PushKit', 'APNs', 'Combine', 'Core Data', 'Firebase', 'Kingfisher'],
    codeTitle: 'VoIPPushHandler.swift',
    codeLanguage: 'Swift',
    codeSnippet: `func pushRegistry(
  _ registry: PKPushRegistry,
  didReceiveIncomingPushWith payload: PKPushPayload,
  for type: PKPushType,
  completion: @escaping () -> Void
) {
  guard type == .voIP, let call = CallPayload(payload.dictionaryPayload) else {
    return completion()
  }
  callProvider.reportIncomingCall(uuid: call.id, handle: call.callerName) { _ in
    completion()
  }
}`,
    visualType: 'voip',
  },
  {
    id: 'flutter-getx-release-pipeline',
    title: 'Cross-Platform Flutter & Automated CI/CD',
    subtitle: 'Shared mobile feature delivery with Dart, GetX state management, Fastlane, and GitHub Actions',
    category: 'flutter',
    categoryLabel: 'Flutter & CI/CD',
    timeframe: 'ToXSL Technologies · 2024 – Present',
    impactMetric: 'Repeatable TestFlight & App Store delivery with zero manual signing friction',
    summary:
      'Contributed cross-platform Flutter application modules using GetX dependency injection and navigation, backed by automated Fastlane + GitHub Actions release lanes.',
    challenge:
      'Delivering cohesive user journeys across iOS and Android while keeping signing certificates, TestFlight distribution, and App Store Connect uploads predictable across teams.',
    architecture: [
      'Structured Flutter feature modules with GetX controllers, lazy bindings, and clean repository contracts.',
      'Automated lint, unit/UI test execution, IPA archiving, and TestFlight uploads using Fastlane and GitHub Actions.',
      'Integrated Firebase services and RESTful multipart upload flows with structured API error states.',
    ],
    outcomes: [
      'Consistent cross-platform navigation and reactive UI state across iOS and Android.',
      'Streamlined release cadence to TestFlight and App Store Connect via versioned CI pipelines.',
      'Shared engineering standards across native iOS and Flutter contributors.',
    ],
    stack: ['Flutter', 'Dart', 'GetX', 'Fastlane', 'GitHub Actions', 'TestFlight', 'App Store Connect'],
    codeTitle: 'feature_binding.dart',
    codeLanguage: 'Dart',
    codeSnippet: `class OrdersBinding extends Bindings {
  @override
  void dependencies() {
    Get.lazyPut<OrdersRepository>(() => RemoteOrdersRepository(Get.find()));
    Get.lazyPut<OrdersController>(() => OrdersController(Get.find()));
  }
}`,
    visualType: 'flutter',
    featured: true,
  },
];

export const EXPERIENCE: ExperienceItem[] = [
  {
    id: 'toxsl-technologies',
    role: 'iOS & Flutter Developer',
    company: 'ToXSL Technologies',
    period: 'Dec 2023 – Present',
    location: 'Mohali, Punjab',
    highlight:
      '25% faster app loading times, plus Core Bluetooth (BLE), real-time signal visualization, and IoT Smart Home/Office delivery.',
    responsibilities: [
      'Develop and maintain native iOS features using Swift, SwiftUI, and UIKit; collaborate with cross-functional teams on requirements, user interfaces, REST APIs, data mapping, and third-party SDKs.',
      'Build cross-platform Flutter features using Dart and GetX (~1 year of hands-on Flutter development within the current role).',
      'Contribute to IoT-enabled Smart Home and Smart Office applications; integrate Amazon Alexa Skills and connected-device workflows.',
      'Apply Core Bluetooth (BLE) for device connectivity and real-time signal visualization; work with local data storage and Firebase/cloud services for application data workflows.',
      'Improve performance and stability through code optimization, debugging, defect resolution, and testing—contributing to a reported 25% improvement in app loading times.',
      'Apply XCTest and XCUITest, investigate runtime and memory issues with Xcode Instruments, and run Fastlane / App Store Connect release workflows.',
    ],
    technologies: [
      'Swift',
      'SwiftUI',
      'UIKit',
      'Core Bluetooth (BLE)',
      'Signal Visualization',
      'Swift Concurrency',
      'Combine',
      'Flutter',
      'Dart',
      'GetX',
      'IoT & Smart Home',
      'Amazon Alexa Skills',
      'Firebase',
      'Fastlane',
      'Instruments',
    ],
  },
  {
    id: 'zapbuild-technologies',
    role: 'iOS Developer',
    company: 'Zapbuild Technologies',
    period: 'Jan 2020 – Dec 2023',
    location: 'Mohali, Punjab',
    highlight: '4 years of full-lifecycle native iOS application engineering, debugging, and optimization.',
    responsibilities: [
      'Collaborated with senior developers and project stakeholders to translate product requirements into native iOS application features and supported ongoing development and maintenance.',
      'Modified and modernized existing iOS codebases to correct defects, debug complex runtime issues, and optimize code for efficiency, maintainability, and reliable production operation.',
      'Wrote clean, modular Swift code adhering to MVVM architecture, separation of concerns, and long-term codebase health.',
      'Delivered regular production updates with RESTful API integrations, Core Data persistence, and push notification support.',
    ],
    technologies: ['Swift', 'UIKit', 'iOS SDK', 'MVVM', 'Alamofire', 'Core Data', 'APNs', 'Git'],
  },
];

export const EDUCATION: EducationItem[] = [
  {
    id: 'mca-ptu',
    degree: 'Master of Computer Applications (MCA)',
    institution: 'Punjab Technical University',
    period: 'Jun 2018 – Jun 2020',
  },
  {
    id: 'bca-ptu',
    degree: 'Bachelor of Computer Applications (BCA)',
    institution: 'Punjab Technical University',
    period: 'Jun 2015 – Jun 2018',
  },
];

export const CORE_COMPETENCIES: string[] = [
  'Native & Cross-Platform Development',
  'Feature Ownership',
  'API & SDK Integration',
  'Architecture & Code Reviews',
  'Performance Optimization',
  'Automated Testing',
  'Release Management',
  'Technical Mentoring',
];

export const SKILL_GROUPS: SkillGroup[] = [
  {
    id: 'languages',
    title: 'Programming Languages',
    domain: 'ios',
    skills: ['Swift', 'Dart'],
  },
  {
    id: 'native-ios',
    title: 'Native iOS Development',
    domain: 'ios',
    skills: ['iOS SDK', 'SwiftUI', 'UIKit', 'Xcode', 'Swift Package Manager (SPM)'],
  },
  {
    id: 'flutter',
    title: 'Flutter Development',
    domain: 'flutter',
    skills: ['Flutter', 'GetX State Management', 'Dependency Management', 'Navigation'],
  },
  {
    id: 'architecture',
    title: 'Architecture & Design',
    domain: 'architecture',
    skills: [
      'MVVM',
      'Modular Architecture',
      'Reusable Components',
      'Separation of Concerns',
      'Clean Code Principles',
    ],
  },
  {
    id: 'concurrency',
    title: 'Concurrency & Memory',
    domain: 'ios',
    skills: [
      'Swift Concurrency',
      'async/await',
      'Grand Central Dispatch (GCD)',
      'Combine',
      'ARC',
      'Retain-Cycle Management',
    ],
  },
  {
    id: 'networking',
    title: 'Networking & Data Handling',
    domain: 'architecture',
    skills: [
      'Alamofire',
      'URLSession',
      'RESTful APIs',
      'JSON Parsing / Codable',
      'Data Mapping',
      'API Error Handling',
      'Multipart & File Uploads',
    ],
  },
  {
    id: 'persistence',
    title: 'Persistence & Security',
    domain: 'architecture',
    skills: ['Core Data', 'Keychain', 'Local Data Storage', 'Secure Credential Storage'],
  },
  {
    id: 'apple-frameworks',
    title: 'Apple Frameworks & Services',
    domain: 'frameworks',
    skills: ['APNs', 'PushKit', 'CallKit', 'StoreKit', 'App Store Connect', 'TestFlight'],
  },
  {
    id: 'third-party',
    title: 'Apple & Cloud Integrations',
    domain: 'frameworks',
    skills: [
      'Firebase',
      'Cloud Services Integration',
      'Sign in with Apple',
      'Google, Facebook & LinkedIn Sign-In',
      'Stripe',
      'PayPal',
      'Razorpay',
      'PayU',
      'Kingfisher',
    ],
  },
  {
    id: 'iot-voice',
    title: 'IoT, Sensors & Visualization',
    domain: 'frameworks',
    skills: [
      'Core Bluetooth (BLE)',
      'Real-Time Signal Visualization',
      'Sensor Data Handling',
      'Smart Home Applications',
      'Smart Office Applications',
      'IoT Mobile Integration',
      'Amazon Alexa Skills Integration',
    ],
  },
  {
    id: 'testing-release',
    title: 'Testing, Performance & Release',
    domain: 'quality',
    skills: [
      'XCTest',
      'XCUITest',
      'Unit Testing & UI Automation',
      'Instruments Profiling',
      'Fastlane',
      'App Store Deployment',
      'CI/CD & GitHub Actions',
      'Git & SVN',
      'SwiftLint, SwiftFormat & SwiftGen',
      'Jira, Trello & Postman',
    ],
  },
];

export const APP_DOMAINS: AppDomain[] = [
  {
    id: 'ecommerce-shopping',
    title: 'E-commerce & Shopping',
    examples: 'Online shopping, product listing, checkout',
    cluster: 'commerce',
    clusterLabel: 'Commerce & Finance',
  },
  {
    id: 'social-networking',
    title: 'Social Networking',
    examples: 'Social media, chat, communities',
    cluster: 'social',
    clusterLabel: 'Social & Lifestyle',
  },
  {
    id: 'fintech-banking',
    title: 'FinTech & Banking',
    examples: 'Digital payments, banking, wallets',
    cluster: 'commerce',
    clusterLabel: 'Commerce & Finance',
  },
  {
    id: 'healthcare-fitness',
    title: 'Healthcare & Fitness',
    examples: 'Doctor booking, fitness tracking',
    cluster: 'social',
    clusterLabel: 'Social & Lifestyle',
  },
  {
    id: 'education-elearning',
    title: 'Education & E-learning',
    examples: 'Online courses, learning platforms',
    cluster: 'enterprise',
    clusterLabel: 'Enterprise & IoT',
  },
  {
    id: 'travel-hospitality',
    title: 'Travel & Hospitality',
    examples: 'Hotel booking, flight booking',
    cluster: 'commerce',
    clusterLabel: 'Commerce & Finance',
  },
  {
    id: 'food-grocery-delivery',
    title: 'Food & Grocery Delivery',
    examples: 'Food ordering, grocery delivery',
    cluster: 'on-demand',
    clusterLabel: 'On-Demand & Mobility',
  },
  {
    id: 'transportation-mobility',
    title: 'Transportation & Mobility',
    examples: 'Cab booking, ride sharing',
    cluster: 'on-demand',
    clusterLabel: 'On-Demand & Mobility',
  },
  {
    id: 'logistics-delivery',
    title: 'Logistics & Delivery',
    examples: 'Parcel tracking, delivery management',
    cluster: 'on-demand',
    clusterLabel: 'On-Demand & Mobility',
  },
  {
    id: 'entertainment-media',
    title: 'Entertainment & Media',
    examples: 'Music, video streaming',
    cluster: 'social',
    clusterLabel: 'Social & Lifestyle',
  },
  {
    id: 'real-estate',
    title: 'Real Estate',
    examples: 'Property listing, property management',
    cluster: 'commerce',
    clusterLabel: 'Commerce & Finance',
  },
  {
    id: 'business-productivity',
    title: 'Business & Productivity',
    examples: 'CRM, project management, ERP',
    cluster: 'enterprise',
    clusterLabel: 'Enterprise & IoT',
  },
  {
    id: 'communication',
    title: 'Communication',
    examples: 'Video calling, messaging, VoIP',
    cluster: 'social',
    clusterLabel: 'Social & Lifestyle',
  },
  {
    id: 'utility-tools',
    title: 'Utility & Tools',
    examples: 'QR scanner, PDF tools, file sharing',
    cluster: 'enterprise',
    clusterLabel: 'Enterprise & IoT',
  },
  {
    id: 'iot-smart-devices',
    title: 'IoT & Smart Devices',
    examples: 'Smart home, smart office, Core Bluetooth (BLE), sensors, Alexa Skills',
    cluster: 'enterprise',
    clusterLabel: 'Enterprise & IoT',
  },
  {
    id: 'automotive',
    title: 'Automotive',
    examples: 'Vehicle tracking, smart parking',
    cluster: 'on-demand',
    clusterLabel: 'On-Demand & Mobility',
  },
];

