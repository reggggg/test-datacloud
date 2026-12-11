import { useContext, useEffect, useRef, useState } from 'react'
import {
  EditorContent,
  Node,
  ReactNodeViewRenderer,
  useEditor,
  useEditorState,
} from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TextAlign from '@tiptap/extension-text-align'
import { Color, TextStyle } from '@tiptap/extension-text-style'
import * as Popover from '@radix-ui/react-popover'
import {
  Bold,
  Heading,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Palette,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignJustify,
  TextAlignStart,
} from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { errorMessage } from '../../lib/errors'
import { cn } from '../../lib/utils'
import type { Widget } from './data'
import { PendingWidgetImages, prepareWidgetImage } from './images'
import {
  defaultTextColor,
  imageAttributes,
  imageNode,
  imageReferences,
  textColor,
  widgetDocument,
} from './richText'
import { WidgetImageNodeView } from './WidgetImageNodeView'

const imageLimit = 5
const colors = [
  ['Charcoal', '#1e293b'],
  ['Slate', '#475569'],
  ['Red', '#b91c1c'],
  ['Orange', '#c2410c'],
  ['Green', '#15803d'],
  ['Teal', '#0f766e'],
  ['Blue', '#1d4ed8'],
  ['Indigo', '#4338ca'],
  ['Purple', '#7e22ce'],
  ['Pink', '#be185d'],
] as const

const ImageBlock = Node.create({
  name: 'widgetImage',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      path: { default: '', rendered: false },
      alt: { default: '', rendered: false },
      align: { default: 'center', rendered: false },
      width: { default: 100, rendered: false },
      widthPx: { default: null, rendered: false },
    }
  },
  parseHTML() {
    return [
      {
        tag: 'figure[data-widget-image]',
        getAttrs: (element) =>
          element instanceof HTMLElement
            ? (imageAttributes({
                path: element.dataset.path,
                alt: element.dataset.alt,
                align: element.dataset.align,
                width: Number(element.dataset.width),
                widthPx: Number(element.dataset.widthPx),
              }) ?? false)
            : false,
      },
    ]
  },
  renderHTML({ node }) {
    const image = imageAttributes(node.attrs)
    return [
      'figure',
      {
        'data-widget-image': '',
        'data-path': image?.path,
        'data-alt': image?.alt,
        'data-align': image?.align,
        'data-width': image?.width,
        'data-width-px': image?.widthPx,
      },
      ['span', {}, image?.alt || 'Image'],
    ]
  },
  addNodeView() {
    return ReactNodeViewRenderer(WidgetImageNodeView)
  },
})

const alignmentOptions = [
  { value: 'left', label: 'Align left', icon: TextAlignStart },
  { value: 'center', label: 'Align center', icon: TextAlignCenter },
  { value: 'right', label: 'Align right', icon: TextAlignEnd },
  { value: 'justify', label: 'Justify text', icon: TextAlignJustify },
]

const extensions = [
  StarterKit.configure({
    blockquote: false,
    code: false,
    codeBlock: false,
    heading: { levels: [4] },
    horizontalRule: false,
    link: false,
    strike: false,
    underline: false,
  }),
  TextStyle,
  Color,
  TextAlign.configure({ types: ['heading', 'paragraph'], defaultAlignment: 'left' }),
  ImageBlock,
]

export default function WidgetTextEditor({
  widget,
  pageId,
  userId,
  onChange,
}: {
  widget: Widget
  pageId: string
  userId?: string
  onChange: (update: (current: Widget) => Widget) => void
}) {
  const [preparing, setPreparing] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const editorContainer = useRef<HTMLDivElement>(null)
  const pendingImages = useContext(PendingWidgetImages)
  const editor = useEditor({
    extensions,
    content: widgetDocument(widget),
    editorProps: {
      handleDrop(view, event) {
        if (!event.dataTransfer?.types.includes('Files')) return false
        const position = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
        dropImage(event.dataTransfer.files, position)
        return true
      },
      attributes: {
        role: 'textbox',
        'aria-label': 'Rich text body',
        'aria-multiline': 'true',
        class: 'min-h-36 max-h-72 overflow-y-auto px-3 py-3 text-sm leading-relaxed outline-none',
      },
    },
    onUpdate: ({ editor }) => {
      const richText = editor.getJSON()
      onChange((current) => ({ ...current, richText, images: undefined }))
    },
  })

  useEffect(() => {
    const card = document.getElementById(`ws-widget-${widget.id}`)
    const body = card?.querySelector<HTMLElement>('.ws-card-detail')
    const element = editorContainer.current
    if (!element || !body) return
    const observer = new ResizeObserver(([entry]) => {
      element.style.setProperty('--ws-card-image-width', `${entry.contentRect.width}px`)
    })
    observer.observe(body)
    return () => observer.disconnect()
  }, [widget.id])

  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive('bold'),
      italic: editor?.isActive('italic'),
      heading: editor?.isActive('heading', { level: 4 }),
      bullets: editor?.isActive('bulletList'),
      numbers: editor?.isActive('orderedList'),
      color: textColor(editor?.getAttributes('textStyle').color),
      alignments: alignmentOptions.map(({ value }) => editor?.isActive({ textAlign: value })),
    }),
  })
  const imageCount = imageReferences(widgetDocument(widget)).length
  const canUpload = Boolean(userId && pendingImages) && imageCount < imageLimit
  const disabled = !editor || preparing

  async function addImage(file?: File, position?: number) {
    if (!file || !editor || !editor.isEditable || !userId || !pendingImages || !canUpload) return
    const insertAt = position ?? editor.state.selection.from
    setUploadError('')
    setPreparing(true)
    editor.setEditable(false, false)
    try {
      const { image, file: preview } = await prepareWidgetImage(file, userId, pageId)
      if (!editor.isDestroyed) {
        editor.setEditable(true, false)
        pendingImages.set(image.path, preview)
        if (!editor.commands.insertContentAt(insertAt, imageNode(image)))
          pendingImages.delete(image.path)
      }
    } catch (error) {
      if (!editor.isDestroyed) setUploadError(errorMessage(error, 'Could not add the image.'))
    } finally {
      if (!editor.isDestroyed) {
        if (!editor.isEditable) editor.setEditable(true, false)
        setPreparing(false)
      }
    }
  }

  function dropImage(files: FileList, position?: number) {
    setDragging(false)
    if (!canUpload || disabled) return
    if (files.length > 1) {
      setUploadError('Drop one image at a time.')
      return
    }
    void addImage(files[0], position)
  }

  const formats = [
    {
      label: 'Bold',
      icon: Bold,
      active: active?.bold,
      apply: () => editor?.chain().focus().toggleBold().run(),
    },
    {
      label: 'Italic',
      icon: Italic,
      active: active?.italic,
      apply: () => editor?.chain().focus().toggleItalic().run(),
    },
    {
      label: 'Heading',
      icon: Heading,
      active: active?.heading,
      apply: () => editor?.chain().focus().toggleHeading({ level: 4 }).run(),
    },
    {
      label: 'Bullet list',
      icon: List,
      active: active?.bullets,
      apply: () => editor?.chain().focus().toggleBulletList().run(),
    },
    {
      label: 'Numbered list',
      icon: ListOrdered,
      active: active?.numbers,
      apply: () => editor?.chain().focus().toggleOrderedList().run(),
    },
    ...alignmentOptions.map(({ value, label, icon }, index) => ({
      label,
      icon,
      active: active?.alignments[index],
      apply: () => editor?.chain().focus().setTextAlign(value).run(),
    })),
  ]

  return (
    <>
      <div className="ws-field-label">Body content</div>
      <div
        ref={editorContainer}
        className={cn(
          'overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-indigo-400',
          dragging && 'border-indigo-500 ring-2 ring-indigo-200',
        )}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return
          event.preventDefault()
          event.dataTransfer.dropEffect = canUpload && !disabled ? 'copy' : 'none'
          setDragging(canUpload && !disabled)
        }}
        onDragLeave={(event) => {
          if (
            !(event.relatedTarget instanceof window.Node) ||
            !event.currentTarget.contains(event.relatedTarget)
          )
            setDragging(false)
        }}
        onDrop={(event) => {
          if (event.defaultPrevented || !event.dataTransfer.types.includes('Files')) return
          event.preventDefault()
          dropImage(event.dataTransfer.files)
        }}
      >
        <div
          role="group"
          aria-label="Text formatting"
          className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 p-1.5"
        >
          {formats.map(({ label, icon: Icon, active, apply }) => (
            <Button
              key={label}
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 aria-pressed:bg-indigo-100 aria-pressed:text-indigo-700"
              aria-label={label}
              aria-pressed={Boolean(active)}
              title={label}
              disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={apply}
            >
              <Icon size={15} />
            </Button>
          ))}

          <Popover.Root>
            <Popover.Trigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="relative size-7"
                aria-label="Text color"
                title="Text color"
                disabled={disabled}
              >
                <Palette size={15} />
                <span
                  className="absolute bottom-0.5 size-1.5 rounded-full"
                  style={{ backgroundColor: active?.color ?? defaultTextColor }}
                />
              </Button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                align="start"
                sideOffset={6}
                aria-label="Text colors"
                className="z-50 w-48 rounded-lg border border-slate-200 bg-white p-3 shadow-lg"
              >
                <div className="mb-2 grid grid-cols-5 gap-2">
                  {colors.map(([label, color]) => (
                    <Popover.Close asChild key={color}>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={label}
                        title={label}
                        className="size-6 border border-black/10 ring-offset-1 aria-pressed:ring-2 aria-pressed:ring-slate-600"
                        aria-pressed={active?.color === color}
                        style={{ backgroundColor: color }}
                        onClick={() => editor?.chain().focus().setColor(color).run()}
                      />
                    </Popover.Close>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <Input
                    type="color"
                    aria-label="Custom text color"
                    title="Custom text color"
                    className="h-7 w-9 cursor-pointer p-0.5"
                    value={active?.color ?? defaultTextColor}
                    onChange={(event) => editor?.commands.setColor(event.target.value)}
                  />
                  <Popover.Close asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      className="min-h-0 px-1.5 py-1 text-xs"
                      onClick={() => editor?.chain().focus().unsetColor().run()}
                    >
                      Default color
                    </Button>
                  </Popover.Close>
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Insert image"
            title={
              !userId
                ? 'Sign in to add images'
                : !canUpload
                  ? 'Five images per widget'
                  : 'Insert image'
            }
            disabled={!canUpload || disabled}
            loading={preparing}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => fileInput.current?.click()}
          >
            {!preparing && <ImagePlus size={15} />}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/svg+xml,.jpg,.jpeg,.png,.svg"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void addImage(file)
            }}
          />
        </div>
        <EditorContent editor={editor} className="ws-rich-text" />
      </div>
      {uploadError && (
        <p className="ws-field-error" role="alert">
          {uploadError}
        </p>
      )}
    </>
  )
}
