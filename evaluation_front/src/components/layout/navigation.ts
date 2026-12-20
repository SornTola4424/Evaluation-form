import {
  Award,
  BarChart3,
  Building2,
  ClipboardList,
  FileSpreadsheet,
  LayoutDashboard,
  RotateCw,
  ShieldCheck,
  SlidersHorizontal,
  User as UserIcon,
  UserCog,
  Users,
} from "lucide-react";
import type { UserProfile } from "@/lib/auth";
import { isAdminUser } from "@/lib/labels";

export interface NavItem {
  title: string;
  titleKm: string;
  href: string;
  icon: React.ElementType;
}

export interface NavGroup {
  title?: string;
  titleKm?: string;
  items: NavItem[];
}

/** The menu for one user: only the pages they can use, in the order they need them. */
export function navigationFor(user: UserProfile | null): NavGroup[] {
  const roles = user?.roles || [];
  const isAdmin = isAdminUser(user);
  const isTeacher = user?.user_type === "TEACHER" || roles.includes("TEACHER");
  const isSystemAdmin =
    user?.is_superuser || user?.is_staff || roles.includes("SUPER_ADMIN") || roles.includes("ADMIN");

  const team: NavItem[] =
    isAdmin || isTeacher || user?.has_team || roles.includes("MANAGER")
      ? [
          {
            title: isAdmin ? "Staff Reviews" : isTeacher ? "Student Reports" : "Team Reports",
            titleKm: isAdmin ? "ការវាយតម្លៃបុគ្គលិក" : isTeacher ? "របាយការណ៍សិស្ស" : "របាយការណ៍ក្រុម",
            href: "/team-reviews",
            icon: Users,
          },
        ]
      : [];

  const groups: NavGroup[] = [
    {
      items: [
        { title: "Dashboard", titleKm: "ទំព័រដើម", href: "/dashboard", icon: LayoutDashboard },
        { title: "My Evaluations", titleKm: "ការវាយតម្លៃរបស់ខ្ញុំ", href: "/my-evaluations", icon: ClipboardList },
        { title: "My Results", titleKm: "លទ្ធផលរបស់ខ្ញុំ", href: "/my-results", icon: Award },
        ...(isAdmin ? [] : team),
      ],
    },
  ];

  if (isAdmin) {
    groups.push({
      title: "Performance review",
      titleKm: "ការវាយតម្លៃការងារ",
      items: [
        { title: "Review Cycles", titleKm: "វដ្តវាយតម្លៃ", href: "/admin/cycles", icon: RotateCw },
        ...team,
        { title: "Scores & Appeals", titleKm: "ពិន្ទុ និងការប្តឹងតវ៉ា", href: "/admin/calibration", icon: SlidersHorizontal },
      ],
    });
  }

  groups.push({
    title: "Forms & surveys",
    titleKm: "ទម្រង់ និងការស្ទង់មតិ",
    items: [
      { title: "Forms", titleKm: "ទម្រង់វាយតម្លៃ", href: "/admin/forms", icon: FileSpreadsheet },
      ...(isAdmin || isTeacher
        ? [{ title: "Reports", titleKm: "របាយការណ៍", href: "/reports", icon: BarChart3 }]
        : []),
    ],
  });

  if (isAdmin) {
    groups.push({
      title: "Administration",
      titleKm: "ការគ្រប់គ្រង",
      items: [
        { title: "Users", titleKm: "អ្នកប្រើប្រាស់", href: "/admin/users", icon: UserCog },
        { title: "Departments", titleKm: "នាយកដ្ឋាន", href: "/admin/departments", icon: Building2 },
        ...(isSystemAdmin
          ? [{ title: "System", titleKm: "ប្រព័ន្ធ", href: "/admin/settings", icon: ShieldCheck }]
          : []),
      ],
    });
  }
  return groups;
}

export const profileItem: NavItem = {
  title: "My Profile", titleKm: "គណនីរបស់ខ្ញុំ", href: "/profile", icon: UserIcon,
};

export const isCurrent = (item: NavItem, pathname: string) =>
  pathname === item.href || pathname.startsWith(`${item.href}/`);
