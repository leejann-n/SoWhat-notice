import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShareMenu } from "./ShareMenu";

const requireLogin = vi.fn();
vi.mock("@/components/auth/AuthProvider", () => ({ useAuth: () => ({ requireLogin }) }));

const ID = "V1StGXR8_Z5jdHi6B-myT";
const FUTURE = new Date(Date.now() + 29 * 86400000).toISOString();
const PAST = new Date(Date.now() - 86400000).toISOString();
const onChange = vi.fn();
const writeText = vi.fn();
const fetchMock = vi.fn();

function setup(props: Partial<React.ComponentProps<typeof ShareMenu>> = {}) {
  return render(<ShareMenu noticeId="n1" persisted onChange={onChange} {...props} />);
}
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  vi.clearAllMocks();
  requireLogin.mockReturnValue(true);
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  fetchMock.mockImplementation((url: string) =>
    url === "/api/share" ? json({ shareId: ID, expiresAt: FUTURE }) : json({ ok: true }),
  );
  vi.stubGlobal("fetch", fetchMock);
});

describe("[공유] (FR-32)", () => {
  it("로그인하지 않았으면 로그인 모달만 열고 아무것도 요청하지 않는다", async () => {
    requireLogin.mockReturnValue(false);
    setup();
    await userEvent.click(screen.getByRole("button", { name: "공유" }));
    expect(requireLogin).toHaveBeenCalledWith("공유하려면 로그인이 필요해요");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("저장하기 전에는 '먼저 저장하면 공유할 수 있어요'", async () => {
    setup({ persisted: false });
    await userEvent.click(screen.getByRole("button", { name: "공유" }));
    expect(screen.getByRole("status")).toHaveTextContent("먼저 저장하면 공유할 수 있어요");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("처음 공유: '링크를 가진 누구나 볼 수 있어요' 확인 → 취소하면 아무것도 만들지 않는다", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "공유" }));
    const dialog = await screen.findByRole("dialog", { name: "이 공지를 공유할까요?" });
    expect(dialog).toHaveTextContent("링크를 가진 누구나 볼 수 있어요");
    await userEvent.click(within(dialog).getByRole("button", { name: "취소" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("확인하면 링크를 만들어 복사하고 알려 준다 (/s/{shareId})", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "공유" }));
    await userEvent.click(await screen.findByRole("button", { name: "공유 링크 만들기" }));
    await screen.findByRole("dialog", { name: "공유 중이에요" });
    expect(fetchMock).toHaveBeenCalledWith("/api/share", expect.objectContaining({ method: "POST", body: JSON.stringify({ noticeId: "n1" }) }));
    expect(onChange).toHaveBeenCalledWith({ shareId: ID, shareExpiresAt: FUTURE });
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/s/${ID}`);
    expect(screen.getByRole("status")).toHaveTextContent("공유 링크를 복사했어요");
    expect(screen.getByTestId("share-url")).toHaveTextContent(`/s/${ID}`);
  });

  it("복사가 막히면 주소를 직접 복사하라고 안내한다", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    setup();
    await userEvent.click(screen.getByRole("button", { name: "공유" }));
    await userEvent.click(await screen.findByRole("button", { name: "공유 링크 만들기" }));
    expect(await screen.findByRole("status")).toHaveTextContent("아래 주소를 직접 복사해 주세요");
  });

  it("서버가 거절하면 그 문구를 보여 주고 링크를 만들지 않는다", async () => {
    fetchMock.mockImplementation(() => json({ message: "먼저 저장하면 공유할 수 있어요" }, 404));
    setup();
    await userEvent.click(screen.getByRole("button", { name: "공유" }));
    await userEvent.click(await screen.findByRole("button", { name: "공유 링크 만들기" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("먼저 저장하면 공유할 수 있어요");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("이미 공유 중이면 확인 없이 관리 창이 열리고 새로 요청하지 않는다", async () => {
    setup({ shareId: ID, shareExpiresAt: FUTURE });
    await userEvent.click(screen.getByRole("button", { name: "공유" }));
    const dialog = await screen.findByRole("dialog", { name: "공유 중이에요" });
    expect(dialog).toHaveTextContent("29일 뒤에 사라져요");
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "링크 복사" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/s/${ID}`));
  });

  it("만료된 링크는 공유 중이 아니다: 다시 확인부터", async () => {
    setup({ shareId: ID, shareExpiresAt: PAST });
    await userEvent.click(screen.getByRole("button", { name: "공유" }));
    expect(await screen.findByRole("dialog", { name: "이 공지를 공유할까요?" })).toBeInTheDocument();
  });

  it("[공유 중지]: 서버에 알리고 공유 정보를 지운다", async () => {
    setup({ shareId: ID, shareExpiresAt: FUTURE });
    await userEvent.click(screen.getByRole("button", { name: "공유" }));
    await userEvent.click(await screen.findByRole("button", { name: "공유 중지" }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ shareId: undefined, shareExpiresAt: undefined }));
    expect(fetchMock).toHaveBeenCalledWith("/api/share/stop", expect.objectContaining({ body: JSON.stringify({ noticeId: "n1" }) }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("공유를 멈췄어요");
  });
});
