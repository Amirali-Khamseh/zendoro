import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { LogOut, Trophy, UserCircle } from "lucide-react";
import { isAuthenticated } from "@/lib/authVerification";
import { logout } from "@/lib/authHelpers";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useUserStore } from "@/zustand/userStore";

const menuClass = "border-white/10 bg-[#0b1324] p-1.5 text-white shadow-xl shadow-black/40";
const menuItemBase =
  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-white/10";
const menuItemClass = `${menuItemBase} text-white/80 hover:text-white`;

/** Signed in or not, following logins and logouts in this tab. */
function useSignedIn() {
  const [signedIn, setSignedIn] = useState(isAuthenticated);
  useEffect(() => {
    const update = () => setSignedIn(isAuthenticated());
    window.addEventListener("auth-change", update);
    return () => window.removeEventListener("auth-change", update);
  }, []);
  return signedIn;
}

const initials = (name: string | undefined) =>
  (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");

function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const user = useUserStore((s) => s.user);
  const ready = useUserStore((s) => s.hasInitialized);
  const fetchMe = useUserStore((s) => s.fetchMe);

  useEffect(() => {
    if (!ready) fetchMe();
  }, [ready, fetchMe]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Your account"
        className="rounded-full ring-offset-2 ring-offset-[#00091d] transition-shadow hover:ring-2 hover:ring-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        <Avatar className="size-8 border border-white/15">
          {user?.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
          <AvatarFallback className="bg-white/10 text-xs font-semibold text-white">
            {initials(user?.name) || <UserCircle className="h-4 w-4" />}
          </AvatarFallback>
        </Avatar>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className={cn(menuClass, "w-60")}>
        {user && (
          <div className="border-b border-white/10 px-2.5 pb-2 pt-1.5">
            <p className="truncate text-sm font-medium text-white">{user.name}</p>
            <p className="truncate text-xs text-white/50">{user.email}</p>
          </div>
        )}
        <div className="pt-1">
          <Link to="/profile" onClick={() => setOpen(false)} className={menuItemClass}>
            <UserCircle className="h-4 w-4 text-white/60" />
            Profile
          </Link>
          <button type="button" onClick={logout} className={cn(menuItemBase, "text-red-300 hover:text-red-200")}>
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The app's header: the logo, Goals (everything else lives inside a goal),
 * and the account menu. Signed out, it shows the logo and a way to log in or
 * sign up.
 */
export function TopBar() {
  const signedIn = useSignedIn();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <header className="relative z-30 shrink-0 border-b border-white/10 bg-[#00091d]/80 backdrop-blur-md">
      <div className="flex h-14 items-center gap-4 px-4 md:gap-6 md:px-6">
        <Link to={signedIn ? "/goals" : "/"} aria-label="Zendoro home" className="flex h-10 shrink-0 items-center">
          <img src="/logo.svg" alt="" className="h-5 w-auto brightness-0 invert md:h-6" />
        </Link>

        {signedIn && (
          <nav aria-label="Main">
            <Link
              to="/goals"
              className="flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors"
              activeProps={{ className: "bg-white/10 text-white" }}
              inactiveProps={{ className: "text-white/60 hover:bg-white/5 hover:text-white" }}
            >
              <Trophy className="h-4 w-4" />
              Goals
            </Link>
          </nav>
        )}

        <div className="ml-auto flex items-center gap-2">
          {signedIn ? (
            <ProfileMenu />
          ) : pathname === "/login" ? (
            <Link to="/signup" className="rounded-lg px-3 py-1.5 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white">
              Sign up
            </Link>
          ) : (
            <Link to="/login" className="rounded-lg px-3 py-1.5 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white">
              Log in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
