import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { api } from "@/lib/api";
import { PatronGate } from "./PatronGate";
import {
  Sparkles,
  Music,
  LogOut,
  ArrowRight,
  X,
  Lock,
  ShieldAlert,
  User,
  AlertCircle,
  Calendar,
} from "lucide-react";

export type ActionGuardConfig = {
  icon?: "music" | "sparkles" | "lock" | "shield" | "user" | "logout" | "alert" | "calendar";
  eyebrow?: string;
  title: string;
  description: string | ReactNode;
  primaryButton?: {
    label: string;
    onClick?: () => void | Promise<void>;
  };
  secondaryButton?: {
    label?: string;
    onClick?: () => void;
  } | null;
  authGate?: {
    audience: "artist" | "patron";
    initialMode?: "create" | "login";
  };
};

export type JoinArtistModalState = "artist" | "customer" | "signup" | null;

/** Open custom action guard modal anywhere with custom text and buttons. */
export function openActionGuardModal(config: ActionGuardConfig) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("kalzo:open-action-guard", { detail: config }),
  );
}

/** Close any active action guard modal in-place without page refresh or navigation */
export function closeActionGuardModal() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("kalzo:close-action-guard"));
}

/** Open the Join as an Artist modal preset. */
export function openJoinArtistModal() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("kalzo:open-join-artist"));
}

/** Open modal blocking artists from booking other performers. */
export function openArtistCannotBookModal() {
  openActionGuardModal({
    icon: "music",
    title: "Artists Cannot Book Performers",
    description:
      "You are currently signed in with an Artist account. Booking invitations and performance reservations can only be submitted from a Patron (Client) account.",
    primaryButton: {
      label: "SIGN OUT & BOOK AS PATRON",
      onClick: async () => {
        await api.auth.signOut();
        openActionGuardModal({
          authGate: { audience: "patron", initialMode: "create" },
          title: "Join as a Patron",
          description: "",
        });
      },
    },
    secondaryButton: {
      label: "STAY AS ARTIST",
      onClick: () => {
        closeActionGuardModal();
      },
    },
  });
}

/** Open modal blocking artists from favoriting other performers. */
export function openArtistCannotFavoriteModal() {
  openActionGuardModal({
    icon: "music",
    eyebrow: "PATRON FEATURE · HOUSE OF KALZO",
    title: "Favorites are for Patrons",
    description:
      "You are currently signed in with an Artist account. Curating a personal collection of favorite performers for gatherings is reserved for Patron accounts.",
    primaryButton: {
      label: "CONTINUE BROWSING",
      onClick: () => {
        closeActionGuardModal();
      },
    },
    secondaryButton: null,
  });
}

/** Open in-place login modal for guests on booking. */
export function openGuestBookingModal() {
  openActionGuardModal({
    authGate: { audience: "patron", initialMode: "login" },
    title: "Sign in to complete booking",
    description: "",
  });
}

/** Open in-place login modal for guests on saving favorites. */
export function openGuestFavoriteModal() {
  openActionGuardModal({
    authGate: { audience: "patron", initialMode: "login" },
    title: "Sign in to save favorites",
    description: "",
  });
}

/** Open vintage-themed alert dialog replacing browser window.alert */
export function openVintageAlert(options: {
  title: string;
  description: string | ReactNode;
  buttonLabel?: string;
  icon?: ActionGuardConfig["icon"];
  eyebrow?: string;
  onClose?: () => void;
}) {
  openActionGuardModal({
    icon: options.icon ?? "sparkles",
    eyebrow: options.eyebrow ?? "NOTICE · HOUSE OF KALZO",
    title: options.title,
    description: options.description,
    primaryButton: {
      label: options.buttonLabel ?? "UNDERSTOOD",
      onClick: () => {
        options.onClose?.();
        closeActionGuardModal();
      },
    },
    secondaryButton: null,
  });
}

/** Open vintage-themed confirm dialog replacing browser window.confirm */
export function openVintageConfirm(options: {
  title: string;
  description: string | ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  icon?: ActionGuardConfig["icon"];
  eyebrow?: string;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
}) {
  openActionGuardModal({
    icon: options.icon ?? "alert",
    eyebrow: options.eyebrow ?? "CONFIRMATION · HOUSE OF KALZO",
    title: options.title,
    description: options.description,
    primaryButton: {
      label: options.confirmLabel ?? "CONFIRM",
      onClick: async () => {
        await options.onConfirm();
        closeActionGuardModal();
      },
    },
    secondaryButton: {
      label: options.cancelLabel ?? "GO BACK",
      onClick: options.onCancel,
    },
  });
}

export function ActionGuardModal() {
  const navigate = useNavigate();
  const [activeConfig, setActiveConfig] = useState<ActionGuardConfig | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Listen to custom action guard requests
    const handleActionGuard = (e: Event) => {
      const detail = (e as CustomEvent<ActionGuardConfig>).detail;
      if (detail) {
        setActiveConfig(detail);
      }
    };

    const handleCloseActionGuard = () => {
      setActiveConfig(null);
    };
    window.addEventListener("kalzo:close-action-guard", handleCloseActionGuard);

    // Listen to join artist preset requests
    const handleJoinArtist = async () => {
      try {
        const { data } = await api.auth.getUser();
        const user = data?.user;
        if (!user) {
          setActiveConfig({
            authGate: { audience: "artist", initialMode: "create" },
            title: "Become a Kalzo Artist",
            description: "",
          });
        } else {
          const role = (user.role as string | undefined)?.toUpperCase();
          if (role === "ARTIST") {
            setActiveConfig({
              icon: "music",
              eyebrow: "EST. MMXXVI · HOUSE OF KALZO",
              title: "You are already a Kalzo Artist",
              description:
                "You are currently signed in with an active Artist account. You can manage your performance calendar, incoming booking invitations, and public portfolio directly in your Artist Panel.",
              primaryButton: {
                label: "GO TO ARTIST PANEL",
                onClick: async () => {
                  setActiveConfig(null);
                  await navigate({ to: "/artist/profile" });
                },
              },
              secondaryButton: {
                label: "CLOSE",
              },
            });
          } else {
            setActiveConfig({
              icon: "sparkles",
              eyebrow: "EST. MMXXVI · HOUSE OF KALZO",
              title: "Signed in as a Patron",
              description:
                "You are currently signed in with a Patron (Client) account. Each artist profile requires a dedicated artist account. To join as an artist, please sign out first or register with an artist account.",
              primaryButton: {
                label: "SIGN OUT & JOIN AS ARTIST",
                onClick: async () => {
                  await api.auth.signOut();
                  setActiveConfig({
                    authGate: { audience: "artist", initialMode: "create" },
                    title: "Become a Kalzo Artist",
                    description: "",
                  });
                },
              },
              secondaryButton: {
                label: "STAY AS PATRON",
              },
            });
          }
        }
      } catch {
        setActiveConfig({
          authGate: { audience: "artist", initialMode: "create" },
          title: "Become a Kalzo Artist",
          description: "",
        });
      }
    };

    window.addEventListener("kalzo:open-action-guard", handleActionGuard);
    window.addEventListener("kalzo:open-join-artist", handleJoinArtist);

    return () => {
      window.removeEventListener("kalzo:open-action-guard", handleActionGuard);
      window.removeEventListener("kalzo:close-action-guard", handleCloseActionGuard);
      window.removeEventListener("kalzo:open-join-artist", handleJoinArtist);
    };
  }, [navigate]);

  if (!activeConfig) return null;

  const handleClose = () => setActiveConfig(null);

  const renderIcon = () => {
    switch (activeConfig.icon) {
      case "music":
        return <Music size={26} />;
      case "lock":
        return <Lock size={26} />;
      case "shield":
        return <ShieldAlert size={26} />;
      case "user":
        return <User size={26} />;
      case "alert":
        return <AlertCircle size={26} />;
      case "calendar":
        return <Calendar size={26} />;
      case "logout":
        return <LogOut size={26} />;
      case "sparkles":
      default:
        return <Sparkles size={26} />;
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative max-h-[92vh] w-full max-w-[560px] overflow-y-auto">
        {activeConfig.authGate ? (
          <div className="relative">
            <PatronGate
              audience={activeConfig.authGate.audience}
              initialMode={activeConfig.authGate.initialMode ?? "create"}
              chooseAudience={false}
              onBack={handleClose}
            />
          </div>
        ) : (
          <div className="relative rounded bg-[#F7EFDC] p-8 text-[#2A1D18] shadow-2xl border border-[#B08D57] outline outline-1 outline-[#B08D57] -outline-offset-8">
            <button
              type="button"
              onClick={handleClose}
              className="absolute right-4 top-4 p-1.5 text-[#8A6D3B] hover:text-[#2A1D18] transition-colors rounded cursor-pointer"
              aria-label="Close"
            >
              <X size={20} />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#E7A042]/20 border border-[#B08D57] text-[#8A6D3B]">
                {renderIcon()}
              </div>

              <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#8A6D3B] mb-1.5">
                {activeConfig.eyebrow ?? "EST. MMXXVI · HOUSE OF KALZO"}
              </p>

              <h3 className="font-serif text-2xl md:text-3xl font-medium mb-3 text-[#2A1D18]">
                {activeConfig.title}
              </h3>

              {typeof activeConfig.description === "string" ? (
                <p className="font-serif text-base text-[#6B5246] mb-6 leading-relaxed max-w-[420px]">
                  {activeConfig.description}
                </p>
              ) : (
                <div className="mb-6">{activeConfig.description}</div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 w-full">
                {activeConfig.primaryButton && (
                  <button
                    type="button"
                    onClick={async () => {
                      const btn = activeConfig.primaryButton;
                      if (btn?.onClick) {
                        await btn.onClick();
                      } else {
                        handleClose();
                      }
                    }}
                    className="flex-1 rounded-full bg-[#E7A042] px-6 py-3.5 font-mono text-xs font-semibold tracking-wider text-[#2A1D18] border border-[#B08D57] shadow-sm hover:bg-[#deb332] transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {activeConfig.primaryButton.label} <ArrowRight size={14} />
                  </button>
                )}

                {activeConfig.secondaryButton !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeConfig.secondaryButton?.onClick) {
                        void activeConfig.secondaryButton.onClick();
                      }
                      handleClose();
                    }}
                    className="rounded-full border border-[#B08D57]/60 px-5 py-3.5 font-mono text-xs tracking-wider text-[#8A6D3B] hover:bg-[#B08D57]/10 transition-colors cursor-pointer"
                  >
                    {activeConfig.secondaryButton?.label ?? "CLOSE"}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Backward compatibility alias for JoinArtistModal */
export const JoinArtistModal = ActionGuardModal;

export function JoinArtistButton({
  className,
  style,
  label = "JOIN THE HOUSE →",
}: {
  className?: string;
  style?: React.CSSProperties;
  label?: string;
}) {
  return (
    <button
      type="button"
      className={className}
      style={style}
      onClick={() => openJoinArtistModal()}
    >
      {label}
    </button>
  );
}
