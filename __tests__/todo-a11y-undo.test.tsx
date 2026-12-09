import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TodoApp, UNDO_TIMEOUT_MS } from "@/components/todo-app"

const SEED = [
  { id: "1", text: "장보기", completed: true },
  { id: "2", text: "청소하기", completed: false },
  { id: "3", text: "운동하기", completed: true },
]

const itemTexts = () =>
  screen.queryAllByRole("listitem").map((li) => li.textContent)
const storedIds = () =>
  JSON.parse(window.localStorage.getItem("todos")!).map(
    (t: { id: string }) => t.id
  )
const undoButton = () => screen.queryByRole("button", { name: "되돌리기" })

beforeEach(() => {
  window.localStorage.setItem("todos", JSON.stringify(SEED))
})

describe("키보드로 할 일 수정", () => {
  it("1. 수정 버튼을 키보드로 눌러 고치고 Enter로 저장하면 포커스가 수정 버튼으로 돌아온다", async () => {
    const user = userEvent.setup()
    render(<TodoApp />)

    screen.getByRole("button", { name: "청소하기 수정" }).focus()
    await user.keyboard("{Enter}")
    const editInput = screen.getByRole("textbox", { name: "할 일 수정" })
    expect(editInput).toHaveFocus()

    await user.clear(editInput)
    await user.type(editInput, "설거지{Enter}")

    expect(itemTexts()).toEqual(["장보기", "설거지", "운동하기"])
    expect(screen.getByRole("button", { name: "설거지 수정" })).toHaveFocus()
  })

  it("2. Escape를 누르면 고친 내용이 버려지고 포커스가 수정 버튼으로 돌아온다", async () => {
    const user = userEvent.setup()
    render(<TodoApp />)

    await user.click(screen.getByRole("button", { name: "청소하기 수정" }))
    const editInput = screen.getByRole("textbox", { name: "할 일 수정" })
    await user.clear(editInput)
    await user.type(editInput, "설거지{Escape}")

    expect(itemTexts()).toEqual(["장보기", "청소하기", "운동하기"])
    expect(screen.getByRole("button", { name: "청소하기 수정" })).toHaveFocus()
  })
})

describe("지운 할 일 되돌리기", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("1. 삭제 후 되돌리기를 누르면 원래 자리로 돌아오고 저장된다", async () => {
    const user = userEvent.setup()
    render(<TodoApp />)

    await user.click(screen.getByRole("button", { name: "청소하기 삭제" }))
    expect(itemTexts()).toEqual(["장보기", "운동하기"])
    expect(screen.getByRole("status")).toHaveTextContent(
      '"청소하기"을(를) 삭제했습니다'
    )

    await user.click(undoButton()!)

    expect(itemTexts()).toEqual(["장보기", "청소하기", "운동하기"])
    expect(storedIds()).toEqual(["1", "2", "3"])
    expect(undoButton()).not.toBeInTheDocument()
  })

  it("2. 완료한 일 지우기 후 되돌리기를 누르면 지운 항목이 모두 원래 자리로 돌아온다", async () => {
    const user = userEvent.setup()
    render(<TodoApp />)

    await user.click(screen.getByRole("button", { name: /완료한 일 지우기/ }))
    expect(itemTexts()).toEqual(["청소하기"])
    expect(screen.getByRole("status")).toHaveTextContent(
      "완료한 일 2개를 지웠습니다"
    )

    await user.click(undoButton()!)

    expect(storedIds()).toEqual(["1", "2", "3"])
  })

  it("3. 지운 사이에 새 할 일을 추가해도 되돌리기가 새 항목을 지우지 않는다", async () => {
    const user = userEvent.setup()
    render(<TodoApp />)

    await user.click(screen.getByRole("button", { name: "운동하기 삭제" }))
    await user.type(
      screen.getByRole("textbox", { name: "새 할 일" }),
      "빨래하기{Enter}"
    )
    await user.click(undoButton()!)

    // 새 항목 때문에 원래 위치는 어긋날 수 있지만, 어떤 항목도 사라지지 않는다
    expect([...itemTexts()].sort()).toEqual(
      ["빨래하기", "장보기", "운동하기", "청소하기"].sort()
    )
  })

  it("4. 일정 시간이 지나면 되돌리기 안내가 사라진다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<TodoApp />)

    await user.click(screen.getByRole("button", { name: "청소하기 삭제" }))
    expect(undoButton()).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(UNDO_TIMEOUT_MS)
    })

    expect(undoButton()).not.toBeInTheDocument()
    expect(itemTexts()).toEqual(["장보기", "운동하기"])
  })
})
