import { config } from "../../config";

export const portfolios = {
  Nitesh: {
    id: "Nitesh",
    name: "Nitesh Kushwaha",
    shortName: "Nitesh",
    badge: "SOFTWARE ENGINEER · AI-NATIVE FULL-STACK",
    role: "Software Engineer & AI-Native Full-Stack Developer",
    location: "India · Remote Worldwide",
    contactLine: "niteshkushwaha.in   •   github.com/niteshdk11   •   niteshdk11@gmail.com",
    photo: "/logo/logo.jpeg",
    about:
      "Software Engineer focused on building scalable systems, AI-native automation platforms, and production web apps that solve real business problems and drive revenue.",
    whatIDo: [
      {
        title: "AI-Native Systems & Agents",
        detail: "LangChain, DeepSeek, multi-account outreach, email classification & scraping pipelines.",
      },
      {
        title: "Production Full-Stack Apps",
        detail: "Next.js, TypeScript, Node.js, FastAPI, Express, PostgreSQL & MongoDB.",
      },
      {
        title: "DevOps & Multi-Service Deploy",
        detail: "Docker, CI/CD, GitHub Actions, Render, Vercel & large-scale data backfilling.",
      },
      {
        title: "3D Web & Interactive Sites",
        detail: "Three.js / R3F, Blender MCP workflows, SaaS & conversion-focused landing pages.",
      },
    ],
    experience: [
      {
        role: "Software Engineer (Contract)",
        org: "Parcero Ltd. · Cali, Colombia (Remote)",
        period: "Jun 2026 – Jul 2026",
        summary:
          "Shipped production features, backend APIs, DB cleanups & large-scale data backfills across international apps using Next.js, TypeScript, PostgreSQL & Docker.",
      },
      {
        role: "AI-Native Full-Stack Developer Intern",
        org: "PropertyLedge & Neighbourhood Voice · Sydney (Remote)",
        period: "Jan 2026 – Jun 2026",
        summary:
          "Built an AI outreach platform with multi-account Gmail, automated scraping & LangChain + DeepSeek email classification and draft generation.",
      },
      {
        role: "Full-Stack Engineer Intern",
        org: "Shree Sai Engineering · Pune, India",
        period: "Feb 2025 – Aug 2025",
        summary:
          "Built a workforce platform with role-based dashboards & AI attendance using facial recognition, liveness detection & QR scanning (Next.js, Node, MongoDB).",
      },
      {
        role: "Web Developer Intern (Part-Time)",
        org: "Brezix Studio · Pune, India",
        period: "Mar 2024 – Dec 2024",
        summary:
          "Crafted restaurant landing pages, real estate portfolios & client-facing web applications using Next.js and Tailwind CSS.",
      },
    ],
    projects: [
      { name: "AttendX", description: "AI workforce & attendance tracking", link: config.moreProjectsLink },
      { name: "IntervuAI", description: "Voice-assisted AI mock interview pro", link: config.moreProjectsLink },
      { name: "Outreach Labs", description: "InstaReach SaaS conversion platform", link: "https://www.outreachlabs.in/instareach" },
      { name: "Lorpy CLI", description: "npm CLI to share local servers via QR", link: config.moreProjectsLink },
      { name: "Tisorah Box", description: "Curated gift box e-commerce store", link: "https://www.tisorahbox.com/" },
      { name: "9SMM", description: "Social media marketplace SaaS dashboard", link: config.moreProjectsLink },
    ],
    blogsLine: "Blender MCP + AI Agent  •  Photos to 3D in Blender  •  LinkedIn AI Outreach  •  Multi-Service Docker Deploy",
    skills: [
      "TypeScript",
      "JavaScript",
      "Next.js",
      "React",
      "Node.js",
      "FastAPI",
      "Express",
      "PostgreSQL",
      "MongoDB",
      "Docker",
      "LangChain",
      "DeepSeek",
      "Three.js",
      "Tailwind",
      "CI/CD",
    ],
    links: {
      resume: config.resume,
      github: config.socialLinks.github,
      linkedin: config.socialLinks.linkedin,
      mail: `mailto:${config.socialLinks.mail}`,
      whatsapp: config.socialLinks.whatsapp,
      moreProjects: config.moreProjectsLink,
    },
    switchLabel: "View Rakesh's Portfolio",
    switchTo: "Rakesh",
  },
  Rakesh: {
    id: "Rakesh",
    name: "Rakesh Kushwaha",
    shortName: "Rakesh",
    badge: "CONTENT CREATOR · YOUTUBER · DIGITAL ENTREPRENEUR",
    role: "Content Creator, YouTuber, Vlogger & Digital Entrepreneur",
    location: "Pune, Maharashtra, India",
    contactLine: "instagram.com/rakeshhdk  •  youtube.com/@rakeshhdk (Rakesh DK Vlogs)  •  rakeshkushwaha0911@gmail.com",
    photo: null,
    initials: "RK",
    about:
      "Rakesh Kushwaha is an Indian content creator and digital entrepreneur passionate about content creation, lifestyle, sports, vlogging, technology and digital innovation. He creates Instagram Reels, YouTube videos, cinematic product showcases and brand promotional content.",
    aboutMore:
      "He enjoys exploring new places, experimenting with creative video production, discovering digital trends and building online businesses.",
    achievements: [
      {
        title: "India Book of Records – Record Holder",
        detail: "Maximum Rope Skips in One Minute by a Child.",
        site: "indiabookofrecords.in",
      },
    ],
    collaborations: {
      brands: ["Denver", "Head & Shoulders"],
      note: "Interested in brand partnerships, influencer marketing, product promotions and UGC campaigns.",
    },
    business: {
      name: "9SMM",
      site: "9smm.in",
      description:
        "A social media marketing and growth services platform focused on Instagram and other digital platforms.",
    },
    socialPresence: [
      "Instagram: instagram.com/rakeshhdk",
      "YouTube: youtube.com/@rakeshhdk (Rakesh DK Vlogs)",
      "Business: 9smm.in  •  Record: indiabookofrecords.in",
    ],
    skills: [
      "Content Creation",
      "Instagram Reels",
      "YouTube Vlogging",
      "Cinematic Videography",
      "Video Editing (Filmora)",
      "Brand Collaborations",
      "Influencer Marketing",
      "Social Media Marketing",
      "Digital Entrepreneurship",
      "AI & Technology",
      "Sports & Fitness",
      "Creative Storytelling",
    ],
    links: {
      instagram: "https://www.instagram.com/rakeshhdk",
      youtube: "https://youtube.com/@rakeshhdk",
      business: "https://9smm.in/",
      records: "https://indiabookofrecords.in/",
      mail: "mailto:rakeshkushwaha0911@gmail.com",
    },
    switchLabel: "Back to Nitesh's Portfolio",
    switchTo: "Nitesh",
  },
};
