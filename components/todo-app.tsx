"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { PencilIcon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useTodos, type RemovedTodo, type Todo } from "@/hooks/use-todos"
import { cn } from "@/lib/utils"

type Filter = "all" | "active" | "completed"

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "active", label: "진행중" },
  { value: "completed", label: "완료" },
]

// 지운 뒤 되돌리기 안내를 보여 주는 시간
export const UNDO_TIMEOUT_MS = 5000

// localStorage 지원 여부는 바뀌지 않으므로 구독할 이벤트가 없다
const subscribeNothing = () => () => {}

type Undo = { message: string; removed: RemovedTodo[] }

export function TodoApp() {
  const {
    todos,
    addTodo,
    toggleTodo,
    deleteTodo,
    editTodo,
    clearCompleted,
    restoreTodos,
  } = useTodos()
  const [draft, setDraft] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [undo, setUndo] = useState<Undo | null>(null)

  // 되돌리기 안내는 잠시 뒤 사라진다. 새로 지우면 시간이 다시 시작된다
  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), UNDO_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [undo])

  const completedCount = todos.filter((todo) => todo.completed).length

  const visibleTodos = todos.filter((todo) =>
    filter === "all"
      ? true
      : filter === "active"
        ? !todo.completed
        : todo.completed
  )

  const removedWhere = (match: (todo: Todo) => boolean): RemovedTodo[] =>
    todos.flatMap((todo, index) => (match(todo) ? [{ todo, index }] : []))

  const handleDelete = (todo: Todo) => {
    const removed = removedWhere((t) => t.id === todo.id)
    deleteTodo(todo.id)
    setUndo({ message: `"${todo.text}"을(를) 삭제했습니다`, removed })
  }

  const handleClearCompleted = () => {
    const removed = removedWhere((t) => t.completed)
    clearCompleted()
    setUndo({
      message: `완료한 일 ${removed.length}개를 지웠습니다`,
      removed,
    })
  }

  const handleUndo = () => {
    if (!undo) return
    restoreTodos(undo.removed)
    setUndo(null)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // 한글 조합 중 Enter는 무시 (중복 추가 방지)
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return
    const text = draft.trim()
    if (!text) return
    addTodo(text)
    setDraft("")
    // 새 항목이 필터에 가려지지 않도록 전체 보기로 돌아간다
    setFilter("all")
  }

  const canSave = useSyncExternalStore(
    subscribeNothing,
    () => "localStorage" in window,
    // 서버는 브라우저 기능을 알 수 없으므로 대부분의 경우인 "저장됨"으로 그린다.
    // hydration이 끝난 뒤 실제 브라우저 값으로 다시 그려 불일치 에러를 막는다
    () => true
  )

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        {canSave
          ? "할 일은 이 브라우저에 저장됩니다"
          : "이 브라우저에서는 할 일이 저장되지 않습니다"}
      </p>
      <Input
        name="new-todo"
        autoComplete="off"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="할 일을 입력하고 Enter…"
        aria-label="새 할 일"
        autoFocus
      />
      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
        <TabsList aria-label="필터">
          {FILTERS.map(({ value, label }) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {visibleTodos.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {todos.length === 0
            ? "할 일이 없습니다"
            : "해당하는 할 일이 없습니다"}
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {visibleTodos.map((todo) => (
            <TodoItem
              key={todo.id}
              todo={todo}
              onToggle={() => toggleTodo(todo.id)}
              onDelete={() => handleDelete(todo)}
              onEdit={(text) => editTodo(todo.id, text)}
            />
          ))}
        </ul>
      )}
      {completedCount > 0 && (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClearCompleted}
            className="text-muted-foreground hover:text-destructive"
          >
            완료한 일 지우기 ({completedCount})
          </Button>
        </div>
      )}
      {/* 화면 읽기 프로그램이 안내를 읽도록 영역은 항상 그려 둔다 */}
      <div role="status" aria-live="polite">
        {undo && (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
            <span className="min-w-0 break-all">{undo.message}</span>
            <Button variant="outline" size="sm" onClick={handleUndo}>
              되돌리기
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

function TodoItem({
  todo,
  onToggle,
  onDelete,
  onEdit,
}: {
  todo: Todo
  onToggle: () => void
  onDelete: () => void
  onEdit: (text: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(todo.text)
  // 편집 종료 후 언마운트 시 발생하는 blur가 다시 저장하지 않도록 막는다
  const editingRef = useRef(false)
  // Enter·Escape로 편집을 끝내면 수정 버튼으로 포커스를 돌려준다
  const restoreFocusRef = useRef(false)
  const editButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!editing && restoreFocusRef.current) {
      restoreFocusRef.current = false
      editButtonRef.current?.focus()
    }
  }, [editing])

  const startEdit = () => {
    setValue(todo.text)
    editingRef.current = true
    setEditing(true)
  }

  const finish = () => {
    editingRef.current = false
    setEditing(false)
  }

  const commit = () => {
    if (!editingRef.current) return
    const text = value.trim()
    // 빈 값이면 원래 텍스트 유지
    if (text && text !== todo.text) onEdit(text)
    finish()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === "Enter") {
      // 포커스가 수정 버튼으로 옮겨 간 뒤 같은 Enter가 버튼을 눌러
      // 편집이 다시 열리지 않도록 기본 동작을 막는다
      e.preventDefault()
      restoreFocusRef.current = true
      commit()
    }
    if (e.key === "Escape") {
      restoreFocusRef.current = true
      finish()
    }
  }

  return (
    <li className="group flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-muted/50">
      <Checkbox
        checked={todo.completed}
        onCheckedChange={onToggle}
        aria-label={`${todo.text} 완료`}
      />
      {editing ? (
        <Input
          name="edit-todo"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={commit}
          aria-label="할 일 수정"
          autoFocus
          className="h-8 flex-1"
        />
      ) : (
        <>
          <span
            onDoubleClick={startEdit}
            className={cn(
              "min-w-0 flex-1 cursor-text py-2 text-sm break-all select-none",
              todo.completed && "text-muted-foreground line-through"
            )}
          >
            {todo.text}
          </span>
          <Button
            ref={editButtonRef}
            variant="ghost"
            size="icon-sm"
            onClick={startEdit}
            aria-label={`${todo.text} 수정`}
            className="text-muted-foreground"
          >
            <PencilIcon aria-hidden="true" />
          </Button>
        </>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onDelete}
        aria-label={`${todo.text} 삭제`}
        className="text-muted-foreground hover:text-destructive"
      >
        <Trash2Icon aria-hidden="true" />
      </Button>
    </li>
  )
}
