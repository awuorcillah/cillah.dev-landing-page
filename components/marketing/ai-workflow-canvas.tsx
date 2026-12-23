'use client'

import { useState, useRef, useMemo, useEffect } from 'react'
import {
  Play,
  MessageSquare,
  HelpCircle,
  Sparkles,
  GitBranch,
  Tag,
  Link2,
  Globe,
  Hand,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
  X,
  Unlink,
  Maximize2,
  Minimize2,
  ArrowUpLeft,
  Save,
  Zap,
  Users,
  Braces,
  Plug,
  Cpu,
  Sliders,
  Calculator,
  Code2,
  Workflow,
  LogOut,
  ChevronDown,
  ChevronRight,
  LocateFixed,
  PanelLeft,
  PanelRight,
} from 'lucide-react'
import {
  CILLAH_QUICK_LINKS,
  GLOBAL_TOOL_CATALOG,
  PUBLISH_CHANNEL_META,
  WORKFLOW_NODE_META,
  type GlobalToolProvider,
  type ProjectVariable,
  type PublishChannelId,
  type WorkflowDefinition,
  type WorkflowEdge,
  type WorkflowNode,
  type WorkflowNodeType,
} from '@/lib/ai-workflow-types'

interface AiWorkflowCanvasProps {
  workflow: WorkflowDefinition
  variables: ProjectVariable[]
  visitedNodeIds: string[]
  activeNodeId?: string | null
  simOpen?: boolean
  targetChannels?: PublishChannelId[]
  onEnsureVariable?: (varName: string) => void
  onChange: (next: WorkflowDefinition) => void
  isFullscreen?: boolean
  onToggleFullscreen?: () => void
  projectName?: string
  workflows?: WorkflowDefinition[]
  activeWorkflowId?: string
  onSelectWorkflow?: (id: string) => void
  onAddWorkflow?: () => void
  onSave?: () => void
  onRun?: () => void
  onPublish?: () => void
  saving?: boolean
  canEdit?: boolean
}

const NODE_WIDTH = 232

const PALETTE_GROUPS: Array<{
  title: string
  items: WorkflowNodeType[]
}> = [
  { title: 'Trigger', items: ['start'] },
  { title: 'Agentic', items: ['ai_respond', 'crew'] },
  { title: 'Conversation', items: ['message_buttons', 'capture_input', 'send_link', 'crm_label'] },
  { title: 'Tools', items: ['api_call', 'function_call', 'integration_action', 'mcp_call'] },
  {
    title: 'Logic',
    items: ['set_var', 'condition', 'operator', 'code', 'sub_workflow', 'human_handoff', 'end'],
  },
]

function renderNodeIcon(type: WorkflowNodeType, className = 'w-3.5 h-3.5') {
  switch (type) {
    case 'start':
      return <Play className={className} />
    case 'ai_respond':
      return <Sparkles className={className} />
    case 'crew':
      return <Users className={className} />
    case 'message_buttons':
      return <MessageSquare className={className} />
    case 'capture_input':
      return <HelpCircle className={className} />
    case 'send_link':
      return <Link2 className={className} />
    case 'crm_label':
      return <Tag className={className} />
    case 'api_call':
      return <Globe className={className} />
    case 'function_call':
      return <Braces className={className} />
    case 'integration_action':
      return <Plug className={className} />
    case 'mcp_call':
      return <Cpu className={className} />
    case 'set_var':
      return <Sliders className={className} />
    case 'condition':
      return <GitBranch className={className} />
    case 'operator':
      return <Calculator className={className} />
    case 'code':
      return <Code2 className={className} />
    case 'sub_workflow':
      return <Workflow className={className} />
    case 'human_handoff':
      return <Hand className={className} />
    case 'end':
      return <LogOut className={className} />
  }
}

function getOutputHandles(node: WorkflowNode): Array<{ id: string; label: string }> {
  if (node.type === 'message_buttons') {
    const btns = Array.isArray(node.data?.buttons) ? node.data.buttons : []
    if (btns.length > 0) {
      return btns.map((b) => ({ id: b.id, label: b.label || 'Button' }))
    }
    return [{ id: 'next', label: 'Next' }]
  }
  if (node.type === 'condition') {
    return [
      { id: 'true', label: 'True' },
      { id: 'false', label: 'False' },
    ]
  }
  if (node.type === 'human_handoff' || node.type === 'end') {
    return []
  }
  return [{ id: 'next', label: 'Next' }]
}

function getNodeExtraPreviewHeight(node: WorkflowNode): number {
  const msgH = node.data?.message ? 24 : 0
  const varH =
    node.type === 'message_buttons' && node.data?.variableName ? 20 : 0
  return msgH + varH
}

function getNodeHeightEstimate(node: WorkflowNode): number {
  const handles = getOutputHandles(node)
  return 78 + handles.length * 24 + getNodeExtraPreviewHeight(node)
}

function getPortWorldPos(node: WorkflowNode, handleId: string): { x: number; y: number } {
  const handles = getOutputHandles(node)
  const hIdx = Math.max(
    0,
    handles.findIndex((h) => h.id === handleId)
  )
  return {
    x: node.x + NODE_WIDTH,
    y: node.y + 66 + getNodeExtraPreviewHeight(node) + hIdx * 24 + 10,
  }
}

export default function AiWorkflowCanvas({
  workflow,
  variables,
  visitedNodeIds,
  activeNodeId = null,
  simOpen = false,
  targetChannels = [],
  onEnsureVariable,
  onChange,
  isFullscreen = false,
  onToggleFullscreen,
  projectName,
  workflows = [],
  activeWorkflowId,
  onSelectWorkflow,
  onAddWorkflow,
  onSave,
  onRun,
  onPublish,
  saving = false,
  canEdit = true,
}: AiWorkflowCanvasProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    workflow.nodes[0]?.id || null
  )
  const [zoom, setZoom] = useState(0.85)
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 40, y: 40 })
  const [panning, setPanning] = useState<{
    startX: number
    startY: number
    origPanX: number
    origPanY: number
  } | null>(null)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const [showPalette, setShowPalette] = useState(true)
  const [showInspector, setShowInspector] = useState(true)
  const [wireDrag, setWireDrag] = useState<{
    sourceId: string
    sourceHandle: string
    label?: string
    startX: number
    startY: number
    currX: number
    currY: number
    clientStartX: number
    clientStartY: number
    isDragging: boolean
  } | null>(null)
  const [quickAddMenu, setQuickAddMenu] = useState<{
    sourceId: string
    sourceHandle: string
    label?: string
    worldX: number
    worldY: number
    screenX: number
    screenY: number
  } | null>(null)
  const [quickAddSearch, setQuickAddSearch] = useState('')
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null)
  const [dragging, setDragging] = useState<{
    nodeId: string
    startX: number
    startY: number
    origX: number
    origY: number
  } | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const msgInputRef = useRef<HTMLTextAreaElement | null>(null)
  const panRef = useRef(pan)
  const zoomRef = useRef(zoom)
  const didPanRef = useRef(false)
  const nodesRef = useRef(workflow.nodes)

  panRef.current = pan
  zoomRef.current = zoom
  nodesRef.current = workflow.nodes

  const fitView = () => {
    const el = viewportRef.current
    const nodes = nodesRef.current
    if (!nodes.length) {
      setZoom(0.85)
      setPan({ x: 40, y: 40 })
      return
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const n of nodes) {
      const h = getNodeHeightEstimate(n)
      if (n.x < minX) minX = n.x
      if (n.y < minY) minY = n.y
      if (n.x + NODE_WIDTH > maxX) maxX = n.x + NODE_WIDTH
      if (n.y + h > maxY) maxY = n.y + h
    }
    if (!el) {
      setZoom(0.85)
      setPan({ x: 40 - minX * 0.85, y: 40 - minY * 0.85 })
      return
    }
    const rect = el.getBoundingClientRect()
    const pad = 64
    const contentW = Math.max(240, maxX - minX)
    const contentH = Math.max(180, maxY - minY)
    const nextZoom = Math.min(
      1.0,
      Math.max(0.45, Math.min((rect.width - pad * 2) / contentW, (rect.height - pad * 2) / contentH))
    )
    const roundedZoom = Number(nextZoom.toFixed(2))
    const nextPanX = Math.round((rect.width - contentW * roundedZoom) / 2 - minX * roundedZoom)
    const nextPanY = Math.round((rect.height - contentH * roundedZoom) / 2 - minY * roundedZoom)
    setZoom(roundedZoom)
    setPan({ x: nextPanX, y: nextPanY })
  }

  useEffect(() => {
    setSelectedNodeId(workflow.nodes[0]?.id || null)
    const timer = window.setTimeout(() => fitView(), 20)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflow.id])

  // Lock page scroll while fullscreen & re-center smoothly when toggling fullscreen
  useEffect(() => {
    if (isFullscreen) {
      const prevOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      const timer = window.setTimeout(() => fitView(), 40)
      return () => {
        document.body.style.overflow = prevOverflow
        window.clearTimeout(timer)
      }
    }
    const timer = window.setTimeout(() => fitView(), 40)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen])

  // Auto-pan smoothly onto the currently active node while testing with ▶ Run
  useEffect(() => {
    if (!activeNodeId) return
    const target = nodesRef.current.find((n) => n.id === activeNodeId)
    const el = viewportRef.current
    if (!target || !el) return
    const rect = el.getBoundingClientRect()
    const currentZoom = zoomRef.current
    const nodeCenterX = target.x + NODE_WIDTH / 2
    const nodeCenterY = target.y + getNodeHeightEstimate(target) / 2
    // Offset slightly left when the right-side Run drawer is open so node stays in clear view
    const rightObstacle = simOpen && isFullscreen && rect.width > 700 ? 200 : 0
    const visibleCenterX = (rect.width - rightObstacle) / 2
    const visibleCenterY = rect.height / 2
    setPan({
      x: Math.round(visibleCenterX - nodeCenterX * currentZoom),
      y: Math.round(visibleCenterY - nodeCenterY * currentZoom),
    })
  }, [activeNodeId, simOpen, isFullscreen])

  // Smooth proportional mouse-wheel panning & Ctrl/Cmd+wheel (or trackpad pinch) zooming around cursor
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect()
        const cursorX = e.clientX - rect.left
        const cursorY = e.clientY - rect.top
        const oldZoom = zoomRef.current
        const clampedDelta = Math.max(-60, Math.min(60, e.deltaY))
        const factor = Math.exp(-clampedDelta * 0.0025)
        const nextZoom = Math.min(1.6, Math.max(0.35, Number((oldZoom * factor).toFixed(3))))
        const oldPan = panRef.current
        const worldX = (cursorX - oldPan.x) / oldZoom
        const worldY = (cursorY - oldPan.y) / oldZoom
        setZoom(nextZoom)
        setPan({
          x: Math.round(cursorX - worldX * nextZoom),
          y: Math.round(cursorY - worldY * nextZoom),
        })
      } else if (e.shiftKey) {
        const delta = e.deltaY || e.deltaX
        setPan((prev) => ({ x: Math.round(prev.x - delta), y: prev.y }))
      } else {
        setPan((prev) => ({
          x: Math.round(prev.x - e.deltaX),
          y: Math.round(prev.y - e.deltaY),
        }))
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [isFullscreen])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (quickAddMenu) {
        setQuickAddMenu(null)
        setQuickAddSearch('')
        return
      }
      if (wireDrag) {
        setWireDrag(null)
        return
      }
      if (isFullscreen && onToggleFullscreen) {
        onToggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isFullscreen, onToggleFullscreen, quickAddMenu, wireDrag])

  const selectedNode = workflow.nodes.find((n) => n.id === selectedNodeId) || null
  const visitedSet = useMemo(() => new Set(visitedNodeIds), [visitedNodeIds])

  const svgBox = useMemo(() => {
    const pad = 600
    if (!workflow.nodes.length) {
      return { minX: -pad, minY: -pad, width: 2200, height: 1600 }
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const n of workflow.nodes) {
      const h = getNodeHeightEstimate(n)
      if (n.x < minX) minX = n.x
      if (n.y < minY) minY = n.y
      if (n.x + NODE_WIDTH > maxX) maxX = n.x + NODE_WIDTH
      if (n.y + h > maxY) maxY = n.y + h
    }
    const bx = Math.floor(minX - pad)
    const by = Math.floor(minY - pad)
    return {
      minX: bx,
      minY: by,
      width: Math.max(1200, Math.ceil(maxX + pad - bx)),
      height: Math.max(900, Math.ceil(maxY + pad - by)),
    }
  }, [workflow.nodes])

  const updateNode = (nodeId: string, updater: (node: WorkflowNode) => WorkflowNode) => {
    onChange({
      ...workflow,
      nodes: workflow.nodes.map((n) => (n.id === nodeId ? updater(n) : n)),
    })
  }

  const buildNodeDefaults = (type: WorkflowNodeType): WorkflowNode['data'] =>
    type === 'message_buttons'
      ? {
          message: 'How can I help you today?',
          buttons: [
            { id: `btn_${Date.now().toString(36)}_1`, label: 'Option 1' },
            { id: `btn_${Date.now().toString(36)}_2`, label: 'Option 2' },
          ],
        }
      : type === 'capture_input'
        ? {
            message: 'Could you tell me more?',
            variableName: variables[0]?.name || 'business_type',
            validation: 'text',
          }
        : type === 'ai_respond'
          ? {
              aiInstruction: 'Answer briefly from the Knowledge Base (max 1 question).',
            }
          : type === 'crew'
            ? {
                crewName: 'Sales Specialist',
                crewRole: 'Handles pricing questions and booking readiness.',
                crewInstruction: 'Guide the customer toward the best fit in 1-2 short sentences.',
              }
            : type === 'condition'
              ? {
                  conditionVar: variables[0]?.name || 'business_type',
                  conditionOp: 'not_empty',
                  conditionValue: '',
                }
              : type === 'set_var'
                ? {
                    variableName: variables[0]?.name || 'stage',
                    setValue: '',
                  }
                : type === 'operator'
                  ? {
                      operatorMode: 'trim',
                      operatorSourceVar: variables[0]?.name || 'contact_name',
                      operatorArg1: '',
                      operatorArg2: '',
                      operatorOutputVar: 'formatted_value',
                    }
                  : type === 'code'
                    ? {
                        codeExpression: '{{contact_name}}',
                        codeOutputVar: 'code_result',
                      }
                    : type === 'sub_workflow'
                      ? {
                          targetWorkflowId:
                            workflows.find((w) => w.id !== workflow.id)?.id || '',
                        }
                      : type === 'crm_label'
                        ? { labelId: 'hot_lead', saveToCrmStage: '' }
                        : type === 'send_link'
                          ? {
                              message:
                                'Tap the button below to pick your date & time and pay KES 5,000 securely via M-Pesa or Card:',
                              linkButtonLabel: 'Book Consultation',
                              linkUrl:
                                'https://www.cillah.dev/go/{{channel}}/consultation?thread={{thread_id}}&company={{business_type}}&phone={{contact_phone}}',
                            }
                          : type === 'api_call'
                            ? { apiMethod: 'POST', apiUrl: '', apiOutputVar: 'api_result' }
                            : type === 'function_call'
                              ? {
                                  functionName: 'custom_function',
                                  functionEndpoint: '',
                                  functionOutputVar: 'fn_result',
                                }
                              : type === 'integration_action'
                                ? {
                                    integrationProvider: 'shopify',
                                    integrationAction: 'lookup_product',
                                    integrationQuery: '{{user_query}}',
                                    integrationEndpoint: '',
                                    integrationOutputVar: 'integration_result',
                                  }
                                : type === 'mcp_call'
                                  ? {
                                      mcpServerUrl: '',
                                      mcpToolName: '',
                                      mcpArgsJson: '{}',
                                      mcpOutputVar: 'mcp_result',
                                    }
                                  : type === 'human_handoff'
                                    ? {
                                        isGlobalTrigger: true,
                                        handoffReason: 'Routed to human agent by workflow.',
                                        handoffAskMessage:
                                          "Of course! Before I bring in a human team member, please share in detail what you'd like to discuss so the right person can help you right away.",
                                        handoffConfirmMessage:
                                          "Thank you! I've shared your details with our team and tagged this chat for a human agent — someone will jump in shortly.",
                                      }
                                    : type === 'end'
                                      ? { message: 'Thanks for chatting with us!', endLabelId: 'resolved' }
                                      : {}

  const addNode = (type: WorkflowNodeType, position?: { x: number; y: number }) => {
    const id = `${type}_${Date.now().toString(36)}`
    const rect = viewportRef.current?.getBoundingClientRect()
    const offset = (workflow.nodes.length % 5) * 28
    const x = position
      ? Math.round(position.x)
      : Math.round((rect ? (rect.width / 2 - pan.x) / zoom - NODE_WIDTH / 2 : 240) + offset)
    const y = position
      ? Math.round(position.y)
      : Math.round((rect ? (rect.height / 2 - pan.y) / zoom - 60 : 180) + offset)

    const newNode: WorkflowNode = {
      id,
      type,
      title: WORKFLOW_NODE_META[type].label,
      x,
      y,
      data: buildNodeDefaults(type),
    }
    onChange({
      ...workflow,
      nodes: [...workflow.nodes, newNode],
    })
    setSelectedNodeId(id)
  }

  const createAndConnectNode = (type: WorkflowNodeType) => {
    if (!quickAddMenu) return
    const id = `${type}_${Date.now().toString(36)}`
    const newNode: WorkflowNode = {
      id,
      type,
      title: WORKFLOW_NODE_META[type].label,
      x: Math.round(quickAddMenu.worldX),
      y: Math.round(quickAddMenu.worldY - 24),
      data: buildNodeDefaults(type),
    }
    const filteredEdges = workflow.edges.filter(
      (e) => !(e.source === quickAddMenu.sourceId && e.sourceHandle === quickAddMenu.sourceHandle)
    )
    const newEdge: WorkflowEdge = {
      id: `edge_${quickAddMenu.sourceId}_${quickAddMenu.sourceHandle}_${id}_${Date.now().toString(36)}`,
      source: quickAddMenu.sourceId,
      sourceHandle: quickAddMenu.sourceHandle,
      target: id,
      ...(quickAddMenu.label ? { label: quickAddMenu.label } : {}),
    }
    onChange({
      ...workflow,
      nodes: [...workflow.nodes, newNode],
      edges: [...filteredEdges, newEdge],
    })
    setSelectedNodeId(id)
    setQuickAddMenu(null)
    setQuickAddSearch('')
  }

  const deleteNode = (nodeId: string) => {
    const nextNodes = workflow.nodes.filter((n) => n.id !== nodeId)
    const nextEdges = workflow.edges.filter((e) => e.source !== nodeId && e.target !== nodeId)
    onChange({ ...workflow, nodes: nextNodes, edges: nextEdges })
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(nextNodes[0]?.id || null)
    }
  }

  const connectEdge = (sourceId: string, sourceHandle: string, targetId: string, label?: string) => {
    if (sourceId === targetId) return
    const filtered = workflow.edges.filter(
      (e) => !(e.source === sourceId && e.sourceHandle === sourceHandle)
    )
    const newEdge: WorkflowEdge = {
      id: `edge_${sourceId}_${sourceHandle}_${targetId}_${Date.now().toString(36)}`,
      source: sourceId,
      sourceHandle,
      target: targetId,
      ...(label ? { label } : {}),
    }
    onChange({ ...workflow, edges: [...filtered, newEdge] })
  }

  const removeEdge = (edgeId: string) => {
    onChange({
      ...workflow,
      edges: workflow.edges.filter((e) => e.id !== edgeId),
    })
  }

  const clientToWorld = (clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return { worldX: 0, worldY: 0, localX: 0, localY: 0, rectW: 800, rectH: 500 }
    const localX = clientX - rect.left
    const localY = clientY - rect.top
    return {
      worldX: (localX - panRef.current.x) / zoomRef.current,
      worldY: (localY - panRef.current.y) / zoomRef.current,
      localX,
      localY,
      rectW: rect.width,
      rectH: rect.height,
    }
  }

  const openQuickAddAt = (
    sourceId: string,
    sourceHandle: string,
    label: string | undefined,
    clientX: number,
    clientY: number
  ) => {
    const pos = clientToWorld(clientX, clientY)
    const menuW = 240
    const menuH = 300
    setQuickAddSearch('')
    setQuickAddMenu({
      sourceId,
      sourceHandle,
      label,
      worldX: pos.worldX,
      worldY: pos.worldY,
      screenX: Math.max(12, Math.min(pos.rectW - menuW - 12, pos.localX)),
      screenY: Math.max(12, Math.min(pos.rectH - menuH - 12, pos.localY)),
    })
  }

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 0 && e.target !== e.currentTarget) return
    if (e.button !== 0 && e.button !== 1) return
    if (e.button === 1) e.preventDefault()
    if (quickAddMenu) {
      setQuickAddMenu(null)
      setQuickAddSearch('')
    }
    didPanRef.current = false
    setPanning({
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    })
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore if capture unsupported
    }
  }

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wireDrag) {
      const pos = clientToWorld(e.clientX, e.clientY)
      setWireDrag((prev) =>
        prev ? { ...prev, currX: pos.worldX, currY: pos.worldY } : null
      )
      return
    }
    if (dragging) {
      const dx = (e.clientX - dragging.startX) / zoom
      const dy = (e.clientY - dragging.startY) / zoom
      updateNode(dragging.nodeId, (n) => ({
        ...n,
        x: Math.round(dragging.origX + dx),
        y: Math.round(dragging.origY + dy),
      }))
      return
    }
    if (panning) {
      const dx = e.clientX - panning.startX
      const dy = e.clientY - panning.startY
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        didPanRef.current = true
      }
      setPan({
        x: Math.round(panning.origPanX + dx),
        y: Math.round(panning.origPanY + dy),
      })
    }
  }

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wireDrag && wireDrag.isDragging) {
      const pos = clientToWorld(e.clientX, e.clientY)
      const hitNode = workflow.nodes.find((n) => {
        if (n.id === wireDrag.sourceId) return false
        const h = getNodeHeightEstimate(n)
        return (
          pos.worldX >= n.x - 20 &&
          pos.worldX <= n.x + NODE_WIDTH + 20 &&
          pos.worldY >= n.y - 20 &&
          pos.worldY <= n.y + h + 20
        )
      })
      const dist = Math.hypot(
        e.clientX - wireDrag.clientStartX,
        e.clientY - wireDrag.clientStartY
      )
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId)
        }
      } catch {
        // ignore
      }
      if (hitNode) {
        connectEdge(wireDrag.sourceId, wireDrag.sourceHandle, hitNode.id, wireDrag.label)
        setWireDrag(null)
        return
      }
      if (dist > 16) {
        openQuickAddAt(
          wireDrag.sourceId,
          wireDrag.sourceHandle,
          wireDrag.label,
          e.clientX,
          e.clientY
        )
        setWireDrag(null)
        return
      }
      // Short click on round dot → enter live click-to-connect mode
      setWireDrag((prev) => (prev ? { ...prev, isDragging: false } : null))
      return
    }
    if (dragging) {
      setDragging(null)
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId)
        }
      } catch {
        // ignore
      }
    }
    if (panning) {
      setPanning(null)
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId)
        }
      } catch {
        // ignore
      }
    }
  }

  const insertVariableIntoMessage = (varName: string) => {
    if (!selectedNode) return
    const token = `{{${varName}}}`
    const current = selectedNode.data?.message || ''
    updateNode(selectedNode.id, (n) => ({
      ...n,
      data: { ...n.data, message: current ? `${current} ${token}` : token },
    }))
  }

  const gridColsClass =
    showPalette && showInspector
      ? 'lg:grid-cols-[200px_1fr_296px]'
      : showPalette
        ? 'lg:grid-cols-[200px_1fr]'
        : showInspector
          ? 'lg:grid-cols-[1fr_296px]'
          : 'grid-cols-1'

  const gridBody = (
    <div
      className={`grid grid-cols-1 ${gridColsClass} gap-3 w-full min-w-0 ${
        isFullscreen ? 'flex-1 min-h-0 overflow-hidden' : ''
      }`}
    >
      {/* LEFT PALETTE (Voiceflow-style categorized node picker) */}
      {showPalette && (
      <div
        className={`rounded-2xl bg-[#0F1422] border border-white/10 p-3 space-y-2.5 overflow-y-auto [scrollbar-width:thin] ${
          isFullscreen ? 'h-full min-h-0' : 'max-h-[640px]'
        }`}
      >
        <div className="flex items-center justify-between px-1">
          <p className="text-[10px] font-black uppercase tracking-wider text-[#C9A66B]">
            Add Nodes
          </p>
        </div>
        {PALETTE_GROUPS.map((group) => {
          const isCollapsed = Boolean(collapsedGroups[group.title])
          return (
            <div key={group.title} className="space-y-1">
              <button
                type="button"
                onClick={() =>
                  setCollapsedGroups((prev) => ({
                    ...prev,
                    [group.title]: !prev[group.title],
                  }))
                }
                className="w-full flex items-center justify-between px-1 py-0.5 text-[10px] font-bold text-slate-500 hover:text-slate-300 uppercase tracking-wider cursor-pointer"
              >
                <span>{group.title}</span>
                {isCollapsed ? (
                  <ChevronRight className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
              {!isCollapsed && (
                <div className="grid grid-cols-2 xl:grid-cols-1 gap-1.5">
                  {group.items.map((type) => {
                    const meta = WORKFLOW_NODE_META[type]
                    return (
                      <button
                        key={type}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-cillah-node', type)
                          e.dataTransfer.effectAllowed = 'copy'
                        }}
                        onClick={() => addNode(type)}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#090B12] hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/20 text-left transition-colors cursor-grab active:cursor-grabbing"
                        title={`${meta.description} (drag onto canvas or click to add)`}
                      >
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${meta.accentBg} ${meta.accentText}`}
                        >
                          {renderNodeIcon(type, 'w-3.5 h-3.5')}
                        </span>
                        <span className="text-[11px] font-bold text-slate-200 truncate">
                          {meta.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
      )}

      {/* CENTER DOTTED DRAG-AND-DROP CANVAS */}
      <div
        className={`rounded-2xl bg-[#0B0F1A] border border-white/10 flex flex-col overflow-hidden min-w-0 ${
          isFullscreen ? 'h-full min-h-0' : 'min-h-[540px] max-h-[640px]'
        }`}
      >
        {/* Canvas Toolbar */}
        <div className="px-3 py-2 border-b border-white/[0.08] bg-[#0F1422] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="text-xs font-bold text-white truncate">{workflow.name}</span>
            <span className="text-[10px] text-slate-400">
              {workflow.nodes.length} nodes · {workflow.edges.length} links
            </span>
            {targetChannels.map((chId) => {
              const chMeta = PUBLISH_CHANNEL_META.find((c) => c.id === chId)
              return (
                <span
                  key={chId}
                  className="px-1.5 py-0.5 rounded-md bg-[#C9A66B]/15 border border-[#C9A66B]/35 text-[#E5C687] text-[9px] font-bold"
                >
                  {chMeta?.label || chId}
                  {chId === 'whatsapp' ? ' · max 3 btns' : ''}
                </span>
              )
            })}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {wireDrag && (
              <button
                type="button"
                onClick={() => setWireDrag(null)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-bold cursor-pointer"
              >
                <X className="w-3 h-3" /> Cancel wire (click node or empty space)
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPalette((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 h-7 rounded-lg border text-[10px] font-bold cursor-pointer ${
                showPalette
                  ? 'bg-white/[0.08] border-white/20 text-white'
                  : 'bg-[#090B12] border-white/10 text-slate-400 hover:text-white'
              }`}
              title="Toggle left node palette"
            >
              <PanelLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Nodes</span>
            </button>
            <button
              type="button"
              onClick={() => setShowInspector((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 h-7 rounded-lg border text-[10px] font-bold cursor-pointer ${
                showInspector
                  ? 'bg-white/[0.08] border-white/20 text-white'
                  : 'bg-[#090B12] border-white/10 text-slate-400 hover:text-white'
              }`}
              title="Toggle right inspector panel"
            >
              <PanelRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Inspector</span>
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
              className="p-1.5 rounded-lg bg-[#090B12] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-bold text-slate-300 w-11 text-center tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}
              className="p-1.5 rounded-lg bg-[#090B12] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={fitView}
              className="inline-flex items-center gap-1 px-2 h-7 rounded-lg bg-[#090B12] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-white text-[10px] font-bold cursor-pointer"
              title="Fit all nodes in view"
            >
              <LocateFixed className="w-3.5 h-3.5" /> Fit
            </button>
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg bg-[#C9A66B]/15 hover:bg-[#C9A66B]/25 border border-[#C9A66B]/45 text-[#E5C687] text-[10px] font-black cursor-pointer"
                title={isFullscreen ? 'Exit full screen (Esc)' : 'Expand canvas full screen'}
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" /> Exit Fullscreen
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" /> Expand
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Infinite Pan & Zoom Dotted Canvas */}
        <div
          ref={viewportRef}
          className={`flex-1 overflow-hidden relative select-none touch-none ${
            panning ? 'cursor-grabbing' : wireDrag ? 'cursor-crosshair' : 'cursor-grab'
          }`}
          style={{
            backgroundImage: 'radial-gradient(rgba(148,163,184,0.24) 1px, transparent 1px)',
            backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }}
          onDragOver={(e) => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={(e) => {
            e.preventDefault()
            const rawType = e.dataTransfer.getData('application/x-cillah-node') as WorkflowNodeType
            if (!rawType || !WORKFLOW_NODE_META[rawType]) return
            const pos = clientToWorld(e.clientX, e.clientY)
            addNode(rawType, { x: pos.worldX - NODE_WIDTH / 2, y: pos.worldY - 28 })
          }}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onClick={(e) => {
            if (didPanRef.current) {
              didPanRef.current = false
              return
            }
            if (wireDrag && !wireDrag.isDragging && e.target === e.currentTarget) {
              openQuickAddAt(
                wireDrag.sourceId,
                wireDrag.sourceHandle,
                wireDrag.label,
                e.clientX,
                e.clientY
              )
              setWireDrag(null)
              return
            }
            if (quickAddMenu && e.target === e.currentTarget) {
              setQuickAddMenu(null)
              setQuickAddSearch('')
            }
          }}
        >
          <div
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transformOrigin: '0 0',
              position: 'absolute',
              top: 0,
              left: 0,
              width: 0,
              height: 0,
            }}
          >
            {/* Unclipped Curved SVG Edges */}
            <svg
              width={svgBox.width}
              height={svgBox.height}
              viewBox={`${svgBox.minX} ${svgBox.minY} ${svgBox.width} ${svgBox.height}`}
              style={{
                position: 'absolute',
                left: svgBox.minX,
                top: svgBox.minY,
                overflow: 'visible',
              }}
              className="pointer-events-none"
            >
                {workflow.edges.map((edge) => {
                  const src = workflow.nodes.find((n) => n.id === edge.source)
                  const dst = workflow.nodes.find((n) => n.id === edge.target)
                  if (!src || !dst) return null
                  const startPos = getPortWorldPos(src, edge.sourceHandle)
                  const x1 = startPos.x
                  const y1 = startPos.y
                  const x2 = dst.x
                  const y2 = dst.y + 24
                  const curve = Math.max(60, Math.abs(x2 - x1) * 0.45)
                  const d = `M ${x1} ${y1} C ${x1 + curve} ${y1}, ${x2 - curve} ${y2}, ${x2} ${y2}`
                  const isVisited = visitedSet.has(src.id) && visitedSet.has(dst.id)
                  const isActiveEdge = Boolean(activeNodeId && dst.id === activeNodeId && visitedSet.has(src.id))
                  const isHovered = hoveredEdgeId === edge.id
                  const isEndpointSelected = selectedNodeId === src.id || selectedNodeId === dst.id
                  const midX = (x1 + x2) / 2
                  const midY = (y1 + y2) / 2
                  const delY = edge.label ? midY + 20 : midY
                  return (
                    <g
                      key={edge.id}
                      className="pointer-events-auto cursor-pointer"
                      onMouseEnter={() => setHoveredEdgeId(edge.id)}
                      onMouseLeave={() => setHoveredEdgeId((prev) => (prev === edge.id ? null : prev))}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      {/* Wide invisible hit target for effortless hover/click */}
                      <path d={d} fill="none" stroke="transparent" strokeWidth={18} />
                      <path
                        d={d}
                        fill="none"
                        stroke={
                          isHovered
                            ? '#f87171'
                            : isActiveEdge
                              ? '#22d3ee'
                              : isVisited
                                ? '#34d399'
                                : '#64748b'
                        }
                        strokeWidth={isHovered || isActiveEdge ? 3 : isVisited ? 2.5 : 1.75}
                        strokeOpacity={isHovered || isActiveEdge || isVisited ? 0.95 : 0.7}
                      />
                      <circle
                        cx={x2}
                        cy={y2}
                        r={isActiveEdge ? 4.5 : 3.5}
                        fill={
                          isHovered
                            ? '#f87171'
                            : isActiveEdge
                              ? '#22d3ee'
                              : isVisited
                                ? '#34d399'
                                : '#C9A66B'
                        }
                      />
                      {edge.label && (
                        <g>
                          <rect
                            x={midX - 42}
                            y={midY - 9}
                            width={84}
                            height={18}
                            rx={9}
                            fill="#090B12"
                            stroke={
                              isHovered
                                ? '#f87171'
                                : isActiveEdge
                                  ? '#22d3ee'
                                  : isVisited
                                    ? '#34d399'
                                    : '#334155'
                            }
                            strokeWidth={isActiveEdge ? 1.5 : 1}
                          />
                          <text
                            x={midX}
                            y={midY + 3.5}
                            textAnchor="middle"
                            fontSize="9"
                            fill="#e2e8f0"
                            fontWeight="600"
                          >
                            {edge.label.length > 14 ? `${edge.label.slice(0, 13)}…` : edge.label}
                          </text>
                        </g>
                      )}
                      {/* One-click disconnect × button */}
                      <g
                        opacity={isHovered || isEndpointSelected ? 1 : 0.35}
                        onClick={(e) => {
                          e.stopPropagation()
                          removeEdge(edge.id)
                          setHoveredEdgeId(null)
                        }}
                      >
                        <circle
                          cx={midX}
                          cy={delY}
                          r={9}
                          fill={isHovered ? '#ef4444' : '#0F1422'}
                          stroke={isHovered ? '#fecaca' : '#64748b'}
                          strokeWidth={1.2}
                        />
                        <text
                          x={midX}
                          y={delY + 3.5}
                          textAnchor="middle"
                          fontSize="11"
                          fill="#ffffff"
                          fontWeight="800"
                        >
                          ×
                        </text>
                      </g>
                    </g>
                  )
                })}

                {/* Live pulled rubber-band string */}
                {wireDrag && (() => {
                  const curve = Math.max(60, Math.abs(wireDrag.currX - wireDrag.startX) * 0.45)
                  const livePath = `M ${wireDrag.startX} ${wireDrag.startY} C ${wireDrag.startX + curve} ${wireDrag.startY}, ${wireDrag.currX - curve} ${wireDrag.currY}, ${wireDrag.currX} ${wireDrag.currY}`
                  return (
                    <g className="pointer-events-none">
                      <path
                        d={livePath}
                        fill="none"
                        stroke="#E5C687"
                        strokeWidth={2.5}
                        strokeDasharray="6 4"
                      />
                      <circle cx={wireDrag.currX} cy={wireDrag.currY} r={5} fill="#E5C687" />
                    </g>
                  )
                })()}
              </svg>

              {/* Draggable Nodes */}
              {workflow.nodes.map((node) => {
                const meta = WORKFLOW_NODE_META[node.type]
                const isSelected = selectedNodeId === node.id
                const isActiveNow = Boolean(activeNodeId && activeNodeId === node.id)
                const isVisited = visitedSet.has(node.id)
                const handles = getOutputHandles(node)

                return (
                  <div
                    key={node.id}
                    style={{
                      position: 'absolute',
                      left: node.x,
                      top: node.y,
                      width: NODE_WIDTH,
                      minHeight: getNodeHeightEstimate(node) - 10,
                    }}
                    onPointerDown={(e) => {
                      if (wireDrag) return
                      if ((e.target as HTMLElement).closest('button, input, textarea, select')) return
                      if (e.button !== 0) return
                      e.stopPropagation()
                      setSelectedNodeId(node.id)
                      setShowInspector(true)
                      setDragging({
                        nodeId: node.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: node.x,
                        origY: node.y,
                      })
                      try {
                        viewportRef.current?.setPointerCapture(e.pointerId)
                      } catch {
                        // ignore
                      }
                    }}
                    onClick={(e) => {
                      e.stopPropagation()
                      if (wireDrag && wireDrag.sourceId !== node.id) {
                        connectEdge(
                          wireDrag.sourceId,
                          wireDrag.sourceHandle,
                          node.id,
                          wireDrag.label
                        )
                        setWireDrag(null)
                        return
                      }
                      setSelectedNodeId(node.id)
                      setShowInspector(true)
                    }}
                    className={`rounded-2xl bg-[#111726] border-2 shadow-xl transition-all select-none cursor-grab active:cursor-grabbing ${
                      isActiveNow
                        ? 'border-cyan-300 ring-4 ring-cyan-400/45 shadow-[0_0_32px_rgba(34,211,238,0.45)] z-20'
                        : isSelected
                          ? 'border-[#C9A66B] shadow-[#C9A66B]/20'
                          : isVisited
                            ? 'border-emerald-400/80 shadow-emerald-500/20'
                            : wireDrag && wireDrag.sourceId !== node.id
                              ? 'border-amber-400/80 cursor-crosshair'
                              : `${meta.accentBorder}`
                    }`}
                  >
                    {/* Live Active Now pill badge while testing in ▶ Run */}
                    {isActiveNow && (
                      <div className="absolute -top-3.5 left-3 px-2 py-0.5 rounded-full bg-cyan-400 text-[#070A12] text-[9px] font-black uppercase tracking-wider shadow-lg flex items-center gap-1 pointer-events-none whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#070A12] animate-ping" />
                        <span>Active Now</span>
                      </div>
                    )}
                    {/* Input dot */}
                    {node.type !== 'start' && (
                      <div
                        className="w-3 h-3 rounded-full bg-slate-300 border-2 border-[#0B0F1A] absolute -left-[7px] top-[18px]"
                        title="Incoming connection"
                      />
                    )}

                    {/* Node Header */}
                    <div
                      className={`px-3 py-2 rounded-t-[14px] border-b border-white/[0.07] flex items-center justify-between gap-2 ${meta.accentBg}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={meta.accentText}>
                          {renderNodeIcon(node.type, 'w-3.5 h-3.5')}
                        </span>
                        <span className="text-[11px] font-black text-white truncate">
                          {node.title}
                        </span>
                      </div>
                      {isVisited && (
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      )}
                    </div>

                    {/* Node Body Preview */}
                    <div className="p-2.5 space-y-2">
                      {node.data?.message && (
                        <p className="text-[10px] text-slate-300 line-clamp-2 leading-snug">
                          {node.data.message}
                        </p>
                      )}
                      {node.type === 'send_link' && (
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#C9A66B]/20 border border-[#C9A66B]/45 text-[#E5C687] text-[10px] font-bold">
                            <Link2 className="w-2.5 h-2.5" />
                            <span>{node.data?.linkButtonLabel || 'Book Consultation'}</span>
                          </div>
                          {node.data?.linkUrl && (
                            <p className="text-[9px] text-slate-400 truncate font-mono">
                              {node.data.linkUrl}
                            </p>
                          )}
                        </div>
                      )}
                      {node.type === 'human_handoff' && node.data?.isGlobalTrigger !== false && (
                        <p className="text-[9px] font-black uppercase tracking-wide text-red-300">
                          🌐 Global Trigger · Captures Details
                        </p>
                      )}
                      {(node.type === 'capture_input' || node.type === 'message_buttons') &&
                        node.data?.variableName && (
                          <p className="text-[10px] text-sky-300 font-semibold truncate">
                            Saves → {`{{${node.data.variableName}}}`}
                          </p>
                        )}
                      {node.type === 'set_var' && (
                        <p className="text-[10px] text-sky-200 font-semibold truncate">
                          {`{{${node.data?.variableName || 'var'}}}`} = {node.data?.setValue || '""'}
                        </p>
                      )}
                      {node.type === 'operator' && (
                        <p className="text-[10px] text-orange-300 font-semibold truncate">
                          {node.data?.operatorMode || 'trim'}({node.data?.operatorSourceVar || 'var'}) →{' '}
                          {node.data?.operatorOutputVar || 'out'}
                        </p>
                      )}
                      {node.type === 'code' && (
                        <p className="text-[10px] text-lime-300 font-mono truncate">
                          {node.data?.codeExpression || 'transform'} → {node.data?.codeOutputVar || 'out'}
                        </p>
                      )}
                      {node.type === 'crew' && (
                        <p className="text-[10px] text-fuchsia-300 line-clamp-2">
                          {node.data?.crewName || 'Specialist'}: {node.data?.crewRole || 'Role'}
                        </p>
                      )}
                      {node.type === 'integration_action' && (
                        <p className="text-[10px] text-teal-300 font-semibold capitalize truncate">
                          {node.data?.integrationProvider || 'shopify'} ·{' '}
                          {node.data?.integrationAction || 'lookup'}
                        </p>
                      )}
                      {node.type === 'function_call' && (
                        <p className="text-[10px] text-indigo-300 font-semibold truncate">
                          fn: {node.data?.functionName || 'custom_function'}
                        </p>
                      )}
                      {node.type === 'mcp_call' && (
                        <p className="text-[10px] text-cyan-200 font-semibold truncate">
                          MCP: {node.data?.mcpToolName || 'select tool'}
                        </p>
                      )}
                      {node.type === 'sub_workflow' && (
                        <p className="text-[10px] text-emerald-200 font-semibold truncate">
                          → {workflows.find((w) => w.id === node.data?.targetWorkflowId)?.name || 'Pick workflow'}
                        </p>
                      )}
                      {node.type === 'crm_label' && (
                        <p className="text-[10px] text-purple-300 font-semibold capitalize">
                          Label: {(node.data?.labelId || '').replace('_', ' ')}
                          {node.data?.saveToCrmStage ? ` · CRM: ${node.data.saveToCrmStage}` : ''}
                        </p>
                      )}
                      {node.type === 'ai_respond' && (
                        <p className="text-[10px] text-violet-300 line-clamp-2">
                          {node.data?.aiInstruction || 'Uses Global Prompt & FAQs'}
                        </p>
                      )}
                      {node.type === 'condition' && (
                        <p className="text-[10px] text-amber-300 font-semibold">
                          If {`{{${node.data?.conditionVar || 'var'}}}`} {node.data?.conditionOp}{' '}
                          {node.data?.conditionValue}
                        </p>
                      )}
                      {node.type === 'end' && (
                        <p className="text-[10px] text-slate-400 font-semibold">
                          Ends chat{node.data?.endLabelId ? ` · ${node.data.endLabelId}` : ''}
                        </p>
                      )}

                      {/* Output Ports */}
                      <div className="space-y-1 pt-0.5">
                        {handles.map((h) => {
                          const linkedEdge = workflow.edges.find(
                            (e) => e.source === node.id && e.sourceHandle === h.id
                          )
                          const isActiveSource =
                            wireDrag?.sourceId === node.id && wireDrag?.sourceHandle === h.id
                          return (
                            <div
                              key={h.id}
                              className="flex items-center justify-between gap-1.5 text-[10px] px-2 py-1 rounded-lg bg-[#090B12] border border-white/[0.06] relative"
                            >
                              <span className="text-slate-300 truncate font-semibold flex-1">
                                {h.label}
                              </span>
                              {linkedEdge && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    removeEdge(linkedEdge.id)
                                  }}
                                  title="Disconnect string"
                                  className="text-slate-500 hover:text-red-300 p-0.5 rounded cursor-pointer shrink-0"
                                >
                                  <Unlink className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onPointerDown={(e) => {
                                  e.stopPropagation()
                                  e.preventDefault()
                                  const startPos = getPortWorldPos(node, h.id)
                                  setWireDrag({
                                    sourceId: node.id,
                                    sourceHandle: h.id,
                                    label: h.id === 'next' ? undefined : h.label,
                                    startX: startPos.x,
                                    startY: startPos.y,
                                    currX: startPos.x,
                                    currY: startPos.y,
                                    clientStartX: e.clientX,
                                    clientStartY: e.clientY,
                                    isDragging: true,
                                  })
                                  try {
                                    viewportRef.current?.setPointerCapture(e.pointerId)
                                  } catch {
                                    // ignore
                                  }
                                }}
                                title="Drag string to another node or empty space to add & connect"
                                className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 cursor-crosshair transition-transform hover:scale-125 ${
                                  isActiveSource
                                    ? 'bg-amber-400 border-white scale-125'
                                    : linkedEdge
                                      ? 'bg-[#C9A66B] border-[#090B12]'
                                      : 'bg-slate-600 border-[#090B12]'
                                }`}
                              />
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )
              })}
          </div>
          {/* Floating Quick-Add Menu when pulling a string to empty canvas */}
          {quickAddMenu && (
            <div
              style={{ left: quickAddMenu.screenX, top: quickAddMenu.screenY }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute z-30 w-60 rounded-2xl bg-[#0F1422] border border-[#C9A66B]/55 shadow-2xl p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black uppercase tracking-wider text-[#E5C687]">
                  Add &amp; Connect Node
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddMenu(null)
                    setQuickAddSearch('')
                  }}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                autoFocus
                value={quickAddSearch}
                onChange={(e) => setQuickAddSearch(e.target.value)}
                placeholder="Search node..."
                className="w-full h-7 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-[11px] text-white focus:outline-none focus:border-[#C9A66B]"
              />
              <div className="max-h-52 overflow-y-auto space-y-1 [scrollbar-width:thin]">
                {PALETTE_GROUPS.flatMap((g) => g.items)
                  .filter((t) => t !== 'start')
                  .filter((t) => {
                    const q = quickAddSearch.toLowerCase().trim()
                    if (!q) return true
                    return WORKFLOW_NODE_META[t].label.toLowerCase().includes(q)
                  })
                  .map((type) => {
                    const meta = WORKFLOW_NODE_META[type]
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => createAndConnectNode(type)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.08] text-left cursor-pointer"
                      >
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${meta.accentBg} ${meta.accentText}`}
                        >
                          {renderNodeIcon(type, 'w-3 h-3')}
                        </span>
                        <span className="text-[11px] font-bold text-slate-200 truncate">
                          {meta.label}
                        </span>
                      </button>
                    )
                  })}
              </div>
            </div>
          )}

          <div className="pointer-events-none absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#090B12]/80 border border-white/10 text-[10px] font-semibold text-slate-400 backdrop-blur-sm">
            Drag canvas to pan · Scroll to move · Ctrl+Scroll zoom · Drag dot to add/connect · Click × to unlink
          </div>
        </div>
      </div>

      {/* RIGHT INSPECTOR PANEL */}
      {showInspector && (
      <div
        className={`rounded-2xl bg-[#0F1422] border border-white/10 p-3.5 space-y-3 overflow-y-auto [scrollbar-width:thin] ${
          isFullscreen ? 'h-full min-h-0' : 'max-h-[640px]'
        }`}
      >
        {!selectedNode ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Click any node on the canvas to edit its message, tools, variables, or connections.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
              <div className="flex items-center gap-2 min-w-0">
                <span className={WORKFLOW_NODE_META[selectedNode.type].accentText}>
                  {renderNodeIcon(selectedNode.type, 'w-4 h-4')}
                </span>
                <span className="text-xs font-black text-white truncate">
                  {WORKFLOW_NODE_META[selectedNode.type].label}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {selectedNode.type !== 'start' && (
                  <button
                    type="button"
                    onClick={() => deleteNode(selectedNode.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/15 cursor-pointer"
                    title="Delete node"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowInspector(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                  title="Hide inspector for full canvas width"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Title */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Node Name
              </label>
              <input
                type="text"
                value={selectedNode.title}
                onChange={(e) =>
                  updateNode(selectedNode.id, (n) => ({ ...n, title: e.target.value }))
                }
                className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
              />
            </div>

            {/* Message text */}
            {(selectedNode.type === 'message_buttons' ||
              selectedNode.type === 'capture_input' ||
              selectedNode.type === 'send_link' ||
              selectedNode.type === 'end') && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {selectedNode.type === 'end' ? 'Closing Message (optional)' : 'Message Text'}
                </label>
                <textarea
                  ref={msgInputRef}
                  rows={3}
                  value={selectedNode.data?.message || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, message: e.target.value },
                    }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B] resize-none"
                />
                {variables.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[9px] text-slate-500">
                      Display a saved variable in this message:
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {variables.slice(0, 8).map((v) => (
                        <button
                          key={v.name}
                          type="button"
                          onClick={() => insertVariableIntoMessage(v.name)}
                          className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-200 text-[9px] font-bold cursor-pointer hover:bg-sky-500/25"
                        >
                          {`{{${v.name}}}`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* End node label */}
            {selectedNode.type === 'end' && (
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Apply Final Chat Label
                </label>
                <select
                  value={selectedNode.data?.endLabelId || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, endLabelId: e.target.value as any },
                    }))
                  }
                  className="w-full h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                >
                  <option value="">No label change</option>
                  <option value="resolved">Resolved (Green)</option>
                  <option value="booked">Booked (Purple)</option>
                  <option value="paid">Paid (Gold)</option>
                  <option value="nurture">Nurture (Blue)</option>
                  <option value="spam">Spam (Pink)</option>
                </select>
              </div>
            )}

            {/* Buttons editor for message_buttons */}
            {selectedNode.type === 'message_buttons' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Quick-Tap Buttons (max 3)
                  </label>
                  {(selectedNode.data?.buttons?.length || 0) < 3 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextBtns = [
                          ...(selectedNode.data?.buttons || []),
                          {
                            id: `btn_${Date.now().toString(36)}`,
                            label: 'New Button',
                          },
                        ]
                        updateNode(selectedNode.id, (n) => ({
                          ...n,
                          data: { ...n.data, buttons: nextBtns },
                        }))
                      }}
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#E5C687] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add
                    </button>
                  )}
                </div>
                {(selectedNode.data?.buttons || []).map((btn, idx) => (
                  <div key={btn.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={20}
                      value={btn.label}
                      onChange={(e) => {
                        const nextBtns = [...(selectedNode.data?.buttons || [])]
                        nextBtns[idx] = { ...btn, label: e.target.value }
                        updateNode(selectedNode.id, (n) => ({
                          ...n,
                          data: { ...n.data, buttons: nextBtns },
                        }))
                      }}
                      className="flex-1 h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nextBtns = (selectedNode.data?.buttons || []).filter(
                          (b) => b.id !== btn.id
                        )
                        updateNode(selectedNode.id, (n) => ({
                          ...n,
                          data: { ...n.data, buttons: nextBtns },
                        }))
                      }}
                      className="p-1.5 rounded text-slate-500 hover:text-red-300 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {/* Save button tap / free-text reply to a variable */}
                <div className="pt-2 border-t border-white/[0.07] space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Save Answer / Button Tap To Variable
                  </label>
                  <p className="text-[9px] text-slate-400 leading-snug">
                    Stores which button they tap (or what they reply) so you can use it in later steps.
                  </p>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="e.g. problem"
                      value={selectedNode.data?.variableName || ''}
                      onChange={(e) =>
                        updateNode(selectedNode.id, (n) => ({
                          ...n,
                          data: {
                            ...n.data,
                            variableName: e.target.value.replace(/[^a-zA-Z0-9_]/g, '_'),
                          },
                        }))
                      }
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-sky-300 font-mono focus:outline-none focus:border-sky-400"
                    />
                    {selectedNode.data?.variableName?.trim() &&
                      onEnsureVariable &&
                      !variables.some(
                        (v) =>
                          v.name.toLowerCase() ===
                          String(selectedNode.data?.variableName || '').trim().toLowerCase()
                      ) && (
                        <button
                          type="button"
                          onClick={() => onEnsureVariable(selectedNode.data!.variableName!.trim())}
                          className="px-2 h-8 rounded-lg bg-sky-500/20 border border-sky-400/50 text-sky-200 text-[10px] font-bold whitespace-nowrap cursor-pointer"
                        >
                          + Save Var
                        </button>
                      )}
                  </div>
                  {variables.filter((v) => !v.isSystem).length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {variables
                        .filter((v) => !v.isSystem)
                        .slice(0, 6)
                        .map((v) => {
                          const isCurrent = selectedNode.data?.variableName === v.name
                          return (
                            <button
                              key={v.name}
                              type="button"
                              onClick={() =>
                                updateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  data: { ...n.data, variableName: v.name },
                                }))
                              }
                              className={`px-1.5 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${
                                isCurrent
                                  ? 'bg-sky-500/30 border-sky-400 text-white'
                                  : 'bg-[#090B12] border-white/10 text-sky-300 hover:border-sky-400/50'
                              }`}
                            >
                              {v.name}
                            </button>
                          )
                        })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Capture Input config */}
            {selectedNode.type === 'capture_input' && (
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Save Reply To Variable
                  </label>
                  <input
                    type="text"
                    value={selectedNode.data?.variableName || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, variableName: e.target.value.replace(/\s+/g, '_') },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-sky-300"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Validation
                  </label>
                  <select
                    value={selectedNode.data?.validation || 'text'}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, validation: e.target.value as any },
                      }))
                    }
                    className="w-full h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                  >
                    <option value="text">Any text</option>
                    <option value="email">Email address</option>
                    <option value="phone">Phone number</option>
                  </select>
                </div>
                {(selectedNode.data?.validation || 'text') === 'text' && (
                  <div className="pt-2 border-t border-white/[0.07] space-y-2">
                    <label className="flex items-start gap-2 text-[11px] text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedNode.data?.aiSmartCapture !== false}
                        onChange={(e) =>
                          updateNode(selectedNode.id, (n) => ({
                            ...n,
                            data: { ...n.data, aiSmartCapture: e.target.checked },
                          }))
                        }
                        className="mt-0.5 accent-[#C9A66B]"
                      />
                      <span>
                        <strong className="text-white">AI Smart Check &amp; Clean Extract</strong>
                        <span className="block text-[9px] text-slate-400">
                          Checks if reply makes sense, flags job seekers/spam as Spam, and saves only the clean value.
                        </span>
                      </span>
                    </label>
                    {selectedNode.data?.aiSmartCapture !== false && (
                      <textarea
                        rows={2}
                        placeholder="Valid answer criteria (e.g. Must be a real business — reject job seekers & gibberish)"
                        value={selectedNode.data?.captureCriteria || ''}
                        onChange={(e) =>
                          updateNode(selectedNode.id, (n) => ({
                            ...n,
                            data: { ...n.data, captureCriteria: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#090B12] border border-white/10 text-[11px] text-white resize-none"
                      />
                    )}
                  </div>
                )}
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Optional Quick Button
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={selectedNode.data?.quickButtonLabel || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, quickButtonLabel: e.target.value },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                  />
                </div>
              </div>
            )}

            {/* AI Agent config */}
            {selectedNode.type === 'ai_respond' && (
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  AI Node Instruction
                </label>
                <textarea
                  rows={4}
                  value={selectedNode.data?.aiInstruction || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, aiInstruction: e.target.value },
                    }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
              </div>
            )}

            {/* Crew specialist agent config */}
            {selectedNode.type === 'crew' && (
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Specialist Name
                  </label>
                  <input
                    type="text"
                    value={selectedNode.data?.crewName || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, crewName: e.target.value },
                      }))
                    }
                    placeholder="e.g. Sales Specialist"
                    className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Role Summary
                  </label>
                  <input
                    type="text"
                    value={selectedNode.data?.crewRole || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, crewRole: e.target.value },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Task Instruction
                  </label>
                  <textarea
                    rows={3}
                    value={selectedNode.data?.crewInstruction || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, crewInstruction: e.target.value },
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                  />
                </div>
              </div>
            )}

            {/* Set Variable config */}
            {selectedNode.type === 'set_var' && (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Variable name"
                  value={selectedNode.data?.variableName || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, variableName: e.target.value.replace(/\s+/g, '_') },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-sky-300"
                />
                <input
                  type="text"
                  placeholder="Value (supports {{var}})"
                  value={selectedNode.data?.setValue || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, setValue: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
              </div>
            )}

            {/* Operator config */}
            {selectedNode.type === 'operator' && (
              <div className="space-y-2">
                <select
                  value={selectedNode.data?.operatorMode || 'trim'}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, operatorMode: e.target.value as any },
                    }))
                  }
                  className="w-full h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                >
                  <option value="trim">Trim whitespace</option>
                  <option value="uppercase">Uppercase</option>
                  <option value="lowercase">Lowercase</option>
                  <option value="append">Append text</option>
                  <option value="replace">Find &amp; Replace</option>
                  <option value="add">Add number</option>
                  <option value="multiply">Multiply number</option>
                </select>
                <input
                  type="text"
                  placeholder="Source variable"
                  value={selectedNode.data?.operatorSourceVar || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, operatorSourceVar: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-sky-300"
                />
                {(selectedNode.data?.operatorMode === 'append' ||
                  selectedNode.data?.operatorMode === 'replace' ||
                  selectedNode.data?.operatorMode === 'add' ||
                  selectedNode.data?.operatorMode === 'multiply') && (
                  <input
                    type="text"
                    placeholder={
                      selectedNode.data?.operatorMode === 'replace' ? 'Find text' : 'Value / number'
                    }
                    value={selectedNode.data?.operatorArg1 || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, operatorArg1: e.target.value },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                  />
                )}
                {selectedNode.data?.operatorMode === 'replace' && (
                  <input
                    type="text"
                    placeholder="Replace with"
                    value={selectedNode.data?.operatorArg2 || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, operatorArg2: e.target.value },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                  />
                )}
                <input
                  type="text"
                  placeholder="Output variable"
                  value={selectedNode.data?.operatorOutputVar || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, operatorOutputVar: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-orange-300"
                />
              </div>
            )}

            {/* Safe Code Transform config */}
            {selectedNode.type === 'code' && (
              <div className="space-y-2">
                <p className="text-[10px] text-slate-400 leading-snug">
                  Safe no-eval helpers: <code className="text-lime-300">pick:api_result:user.name</code>,{' '}
                  <code className="text-lime-300">match:msg:\d+</code>, or template text with{' '}
                  <code className="text-sky-300">{`{{var}}`}</code>.
                </p>
                <textarea
                  rows={3}
                  value={selectedNode.data?.codeExpression || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, codeExpression: e.target.value },
                    }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090B12] border border-white/10 text-xs font-mono text-lime-200"
                />
                <input
                  type="text"
                  placeholder="Save result to variable"
                  value={selectedNode.data?.codeOutputVar || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, codeOutputVar: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-sky-300"
                />
              </div>
            )}

            {/* Sub-Workflow config */}
            {selectedNode.type === 'sub_workflow' && (
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Target Workflow
                </label>
                <select
                  value={selectedNode.data?.targetWorkflowId || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, targetWorkflowId: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                >
                  <option value="">— Select workflow —</option>
                  {workflows
                    .filter((w) => w.id !== workflow.id)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* Condition config */}
            {selectedNode.type === 'condition' && (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Variable name"
                  value={selectedNode.data?.conditionVar || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, conditionVar: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
                <select
                  value={selectedNode.data?.conditionOp || 'not_empty'}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, conditionOp: e.target.value as any },
                    }))
                  }
                  className="w-full h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                >
                  <option value="not_empty">is not empty</option>
                  <option value="is_empty">is empty</option>
                  <option value="equals">equals</option>
                  <option value="contains">contains</option>
                </select>
                {(selectedNode.data?.conditionOp === 'equals' ||
                  selectedNode.data?.conditionOp === 'contains') && (
                  <input
                    type="text"
                    placeholder="Compare value"
                    value={selectedNode.data?.conditionValue || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, conditionValue: e.target.value },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                  />
                )}
              </div>
            )}

            {/* CRM & Label config */}
            {selectedNode.type === 'crm_label' && (
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Chat Label
                  </label>
                  <select
                    value={selectedNode.data?.labelId || 'hot_lead'}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, labelId: e.target.value as any },
                      }))
                    }
                    className="w-full h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                  >
                    <option value="hot_lead">Hot Lead (Orange)</option>
                    <option value="booked">Booked (Purple)</option>
                    <option value="paid">Paid (Gold)</option>
                    <option value="signed_up">Signed Up (Teal)</option>
                    <option value="nurture">Nurture (Blue)</option>
                    <option value="resolved">Resolved (Green)</option>
                    <option value="request_human">Request Human (Red)</option>
                    <option value="spam">Spam (Pink)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Also Save to CRM Stage
                  </label>
                  <select
                    value={selectedNode.data?.saveToCrmStage || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, saveToCrmStage: e.target.value as any },
                      }))
                    }
                    className="w-full h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                  >
                    <option value="">Label chat only</option>
                    <option value="nurture">Save lead in Nurture</option>
                    <option value="hot_lead">Save lead in Hot Lead</option>
                  </select>
                </div>
              </div>
            )}

            {/* Send Link config (CTA Button + Spacious Actual URL underneath) */}
            {selectedNode.type === 'send_link' && (
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Link Button Label (max 20 chars)
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    placeholder="e.g. Book Consultation"
                    value={selectedNode.data?.linkButtonLabel || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, linkButtonLabel: e.target.value },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-[#C9A66B]/45 text-xs font-bold text-[#E5C687]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Actual Link URL (opens when button is tapped)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="https://www.cillah.dev/go/{{channel}}/consultation?thread={{thread_id}}&company={{business_type}}&phone={{contact_phone}}"
                    value={selectedNode.data?.linkUrl || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, linkUrl: e.target.value },
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-[#090B12] border border-white/15 text-[11px] text-slate-100 font-mono break-all resize-none focus:outline-none focus:border-[#C9A66B]"
                  />
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    Auto-Fill Cillah.dev Links
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {CILLAH_QUICK_LINKS.map((ql) => (
                      <button
                        key={ql.id}
                        type="button"
                        onClick={() =>
                          updateNode(selectedNode.id, (n) => ({
                            ...n,
                            data: {
                              ...n.data,
                              linkButtonLabel: ql.buttonLabel,
                              linkUrl: ql.url,
                            },
                          }))
                        }
                        className="px-2 py-1 rounded-lg bg-[#C9A66B]/15 hover:bg-[#C9A66B]/25 border border-[#C9A66B]/40 text-[#E5C687] text-[10px] font-bold cursor-pointer"
                      >
                        {ql.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* API Call config */}
            {selectedNode.type === 'api_call' && (
              <div className="space-y-2">
                <select
                  value={selectedNode.data?.apiMethod || 'POST'}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, apiMethod: e.target.value as any },
                    }))
                  }
                  className="w-full h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                >
                  <option value="POST">POST</option>
                  <option value="GET">GET</option>
                </select>
                <input
                  type="text"
                  placeholder="https://..."
                  value={selectedNode.data?.apiUrl || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, apiUrl: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Save response to variable"
                  value={selectedNode.data?.apiOutputVar || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, apiOutputVar: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-sky-300"
                />
              </div>
            )}

            {/* Function Call config */}
            {selectedNode.type === 'function_call' && (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Function name"
                  value={selectedNode.data?.functionName || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, functionName: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Endpoint URL (https://...)"
                  value={selectedNode.data?.functionEndpoint || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, functionEndpoint: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Save output to variable"
                  value={selectedNode.data?.functionOutputVar || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, functionOutputVar: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-sky-300"
                />
              </div>
            )}

            {/* Integration Action config */}
            {selectedNode.type === 'integration_action' && (
              <div className="space-y-2">
                <select
                  value={selectedNode.data?.integrationProvider || 'shopify'}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, integrationProvider: e.target.value as GlobalToolProvider },
                    }))
                  }
                  className="w-full h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                >
                  {GLOBAL_TOOL_CATALOG.filter((g) => g.category === 'integration').map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Action (e.g. lookup_product)"
                  value={selectedNode.data?.integrationAction || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, integrationAction: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder={
                    selectedNode.data?.integrationProvider === 'shopify'
                      ? 'Store domain (optional if in KB)'
                      : 'Webhook / Endpoint URL'
                  }
                  value={selectedNode.data?.integrationEndpoint || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, integrationEndpoint: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Query (e.g. {{product_name}})"
                  value={selectedNode.data?.integrationQuery || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, integrationQuery: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Save result to variable"
                  value={selectedNode.data?.integrationOutputVar || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, integrationOutputVar: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-teal-300"
                />
              </div>
            )}

            {/* MCP Call config */}
            {selectedNode.type === 'mcp_call' && (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="MCP server RPC URL"
                  value={selectedNode.data?.mcpServerUrl || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, mcpServerUrl: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Tool name"
                  value={selectedNode.data?.mcpToolName || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, mcpToolName: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
                <textarea
                  rows={2}
                  placeholder='{"query": "{{user_input}}"}'
                  value={selectedNode.data?.mcpArgsJson || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, mcpArgsJson: e.target.value },
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#090B12] border border-white/10 text-xs font-mono text-white"
                />
                <input
                  type="text"
                  placeholder="Save result to variable"
                  value={selectedNode.data?.mcpOutputVar || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, mcpOutputVar: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-xs text-cyan-200"
                />
              </div>
            )}

            {/* Global Human Handoff config */}
            {selectedNode.type === 'human_handoff' && (
              <div className="space-y-2.5">
                <label className="flex items-start gap-2 text-[11px] text-slate-200 cursor-pointer p-2 rounded-lg bg-red-500/10 border border-red-500/25">
                  <input
                    type="checkbox"
                    checked={selectedNode.data?.isGlobalTrigger !== false}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, isGlobalTrigger: e.target.checked },
                      }))
                    }
                    className="mt-0.5 accent-red-400"
                  />
                  <span>
                    <strong className="text-red-200">🌐 Global Trigger</strong>
                    <span className="block text-[9px] text-slate-300">
                      Runs from ANY step whenever a client asks to chat with a human instead of a bot.
                    </span>
                  </span>
                </label>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Step 1: Ask User for Details
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Ask what they would like to discuss in detail..."
                    value={selectedNode.data?.handoffAskMessage || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, handoffAskMessage: e.target.value },
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white resize-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Step 2: Confirmation After Tagging Request Human
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Confirm their details were sent to a human team member..."
                    value={selectedNode.data?.handoffConfirmMessage || ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, (n) => ({
                        ...n,
                        data: { ...n.data, handoffConfirmMessage: e.target.value },
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white resize-none"
                  />
                </div>
              </div>
            )}

            {/* Outgoing Connections */}
            {getOutputHandles(selectedNode).length > 0 && (
              <div className="pt-2 border-t border-white/[0.08] space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#C9A66B]">
                  Connect Next Step
                </p>
                {getOutputHandles(selectedNode).map((h) => {
                  const edge = workflow.edges.find(
                    (e) => e.source === selectedNode.id && e.sourceHandle === h.id
                  )
                  return (
                    <div key={h.id} className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-semibold truncate">{h.label}</span>
                        {edge && (
                          <button
                            type="button"
                            onClick={() => removeEdge(edge.id)}
                            className="inline-flex items-center gap-0.5 text-red-300 hover:underline cursor-pointer"
                          >
                            <Unlink className="w-2.5 h-2.5" /> Remove
                          </button>
                        )}
                      </div>
                      <select
                        value={edge?.target || ''}
                        onChange={(e) => {
                          const targetId = e.target.value
                          if (!targetId) {
                            if (edge) removeEdge(edge.id)
                            return
                          }
                          connectEdge(
                            selectedNode.id,
                            h.id,
                            targetId,
                            h.id === 'next' ? undefined : h.label
                          )
                        }}
                        className="w-full h-8 px-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                      >
                        <option value="">— Not connected —</option>
                        {workflow.nodes
                          .filter((n) => n.id !== selectedNode.id)
                          .map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.title}
                            </option>
                          ))}
                      </select>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>
      )}
    </div>
  )

  if (isFullscreen) {
    return (
      <div className="fixed inset-0 h-[100dvh] w-screen overflow-hidden z-[90] bg-[#070A12] flex flex-col p-3 gap-3">
        {/* FULLSCREEN TOP BAR with outward-pointing Back arrow */}
        <div className="rounded-2xl bg-[#0F1422] border border-white/10 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-black text-white cursor-pointer shrink-0"
              title="Back to Studio (Esc)"
            >
              <ArrowUpLeft className="w-4 h-4 text-[#E5C687]" />
              <span>Back</span>
            </button>
            {projectName && (
              <span className="text-xs font-black text-white truncate hidden sm:inline">
                {projectName}
              </span>
            )}
            <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] max-w-[46vw]">
              {workflows.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => onSelectWorkflow?.(wf.id)}
                  className={`px-2.5 h-7 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                    (activeWorkflowId || workflow.id) === wf.id
                      ? 'bg-[#C9A66B]/20 border border-[#C9A66B]/55 text-[#E5C687]'
                      : 'bg-white/[0.05] border border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {wf.name}
                </button>
              ))}
              {onAddWorkflow && (
                <button
                  type="button"
                  onClick={onAddWorkflow}
                  className="inline-flex items-center gap-1 px-2 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-bold text-slate-200 cursor-pointer shrink-0"
                >
                  <Plus className="w-3 h-3" /> Workflow
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onSave && (
              <button
                type="button"
                disabled={saving || !canEdit}
                onClick={onSave}
                className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> Save
              </button>
            )}
            {onRun && (
              <button
                type="button"
                onClick={onRun}
                className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Run
              </button>
            )}
            {onPublish && (
              <button
                type="button"
                disabled={!canEdit}
                onClick={onPublish}
                className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5 fill-current" /> Publish
              </button>
            )}
          </div>
        </div>

        {gridBody}
      </div>
    )
  }

  return gridBody
}
