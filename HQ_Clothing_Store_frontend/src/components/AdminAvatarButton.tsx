import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

interface StoredAdminAvatarInfo {
  initial: string;
  displayName: string;
  avatarUrl: string;
}

interface AdminAvatarButtonProps {
  size?: "sm" | "lg";
  interactive?: boolean;
}

function readAdminAvatarInfo(): StoredAdminAvatarInfo {
  try {
    const raw = sessionStorage.getItem("auth");
    if (!raw) {
      return { initial: "A", displayName: "Quản trị viên", avatarUrl: "" };
    }
    const parsed = JSON.parse(raw) as {
      user?: {
        full_name?: string;
        fullName?: string;
        email?: string;
        avatar?: string;
        avatar_url?: string;
        AvatarUrl?: string;
      };
    };
    const user = parsed.user;
    const displayName =
      user?.full_name || user?.fullName || user?.email || "Quản trị viên";
    const initial = displayName.trim().charAt(0).toUpperCase() || "A";
    const avatarUrl = (
      user?.avatar ||
      user?.avatar_url ||
      user?.AvatarUrl ||
      ""
    ).trim();

    return { initial, displayName, avatarUrl };
  } catch {
    return { initial: "A", displayName: "Quản trị viên", avatarUrl: "" };
  }
}

const AdminAvatarButton = ({
  size = "sm",
  interactive = true,
}: AdminAvatarButtonProps) => {
  const navigate = useNavigate();
  const [info, setInfo] = useState<StoredAdminAvatarInfo>(readAdminAvatarInfo);
  const [failedUrl, setFailedUrl] = useState<string>("");

  useEffect(() => {
    const syncAvatar = () => {
      setInfo(readAdminAvatarInfo());
    };
    window.addEventListener("hq-admin-profile-updated", syncAvatar);
    window.addEventListener("storage", syncAvatar);
    return () => {
      window.removeEventListener("hq-admin-profile-updated", syncAvatar);
      window.removeEventListener("storage", syncAvatar);
    };
  }, []);

  const showImage = Boolean(info.avatarUrl) && failedUrl !== info.avatarUrl;

  const sizeClass =
    size === "lg"
      ? "h-24 w-24 text-3xl font-extrabold"
      : "h-9 w-9 text-xs font-bold";

  const baseClass = `inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-linear-to-br from-indigo-500 to-violet-600 text-white shadow-xs ring-1 ring-[#EAE8E3] ${sizeClass} ${
    interactive ? "cursor-pointer transition hover:opacity-90" : ""
  }`;

  const content = showImage ? (
    <img
      src={info.avatarUrl}
      alt={info.displayName}
      onError={() => setFailedUrl(info.avatarUrl)}
      className="h-full w-full object-cover"
    />
  ) : (
    info.initial
  );

  if (!interactive) {
    return (
      <div title={info.displayName} className={baseClass}>
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => navigate("/admin/profile")}
      title="Tài khoản quản trị"
      aria-label="Tài khoản quản trị"
      className={baseClass}
    >
      {content}
    </button>
  );
};

export default AdminAvatarButton;
