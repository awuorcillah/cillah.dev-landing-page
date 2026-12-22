'use client'

import { useState, useRef, useMemo } from 'react'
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
} from 'lucide-react'
import {
  WORKFLOW_NODE_META,
  type ProjectVariable,
  type WorkflowDefinition,
  type WorkflowEdge,
  type WorkflowNode,
  type WorkflowNodeType,
} from '@/lib/ai-workflow-types'

interface AiWorkflowCanvasProps {
  workflow: WorkflowDefinition
  variables: ProjectVariable[]
  visitedNodeIds: string[]
  onChange: (next: WorkflowDefinition) => void
}

const NODE_WIDTH = 228

const PALETTE_GROUPS: Array<{
  title: string
  items: WorkflowNodeType[]
}> = [
  { title: 'Trigger', items: ['start'] },
  { title: 'Conversation', items: ['message_buttons', 'capture_input', 'ai_respond'] },
  { title: 'Logic', items: ['condition'] },
  { title: 'Actions & Tools', items: ['crm_label', 'send_link', 'api_call', 'human_handoff'] },
]

function renderNodeIcon(type: WorkflowNodeType, className = 'w-3.5 h-3.5') {
  switch (type) {
    case 'start':
      return <Play className={className} />
    case 'message_buttons':
      return <MessageSquare className={className} />
    case 'capture_input':
      return <HelpCircle className={className} />
    case 'ai_respond':
      return <Sparkles className={className} />
    case 'condition':
      return <GitBranch className={className} />
    case 'crm_label':
      return <Tag className={className} />
    case 'send_link':
      return <Link2 className={className} />
    case 'api_call':
      return <Globe className={className} />
    case 'human_handoff':
      return <Hand className={className} />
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
  if (node.type === 'human_handoff') {
    return []
  }
  return [{ id: 'next', label: 'Next' }]
}

function getNodeHeightEstimate(node: WorkflowNode): number {
  const handles = getOutputHandles(node)
  return 76 + handles.length * 24 + (node.data?.message ? 24 : 0)
}

export default function AiWorkflowCanvas({
  workflow,
  variables,
  visitedNodeIds,
  onChange,
}: AiWorkflowCanvasProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    workflow.nodes[0]?.id || null
  )
  const [zoom, setZoom] = useState(0.85)
  const [connecting, setConnecting] = useState<{
    sourceId: string
    sourceHandle: string
    label?: string
  } | null>(null)
  const [dragging, setDragging] = useState<{
    nodeId: string
    startX: number
    startY: number
    origX: number
    origY: number
  } | null>(null)
  const [canvasScrollRefEl, setCanvasScrollRefEl] = useState<HTMLDivElement | null>(null)
  const msgInputRef = useRef<HTMLTextAreaElement | null>(null)

  const selectedNode = workflow.nodes.find((n) => n.id === selectedNodeId) || null
  const visitedSet = useMemo(() => new Set(visitedNodeIds), [visitedNodeIds])

  const canvasBounds = useMemo(() => {
    let maxX = 1100
    let maxY = 680
    for (const n of workflow.nodes) {
      if (n.x + NODE_WIDTH + 180 > maxX) maxX = n.x + NODE_WIDTH + 180
      if (n.y + 260 > maxY) maxY = n.y + 260
    }
    return { width: maxX, height: maxY }
  }, [workflow.nodes])

  const updateNode = (nodeId: string, updater: (node: WorkflowNode) => WorkflowNode) => {
    onChange({
      ...workflow,
      nodes: workflow.nodes.map((n) => (n.id === nodeId ? updater(n) : n)),
    })
  }

  const addNode = (type: WorkflowNodeType) => {
    const id = `${type}_${Date.now().toString(36)}`
    const scrollX = canvasScrollRefEl ? Math.round(canvasScrollRefEl.scrollLeft / zoom) : 100
    const scrollY = canvasScrollRefEl ? Math.round(canvasScrollRefEl.scrollTop / zoom) : 80
    const offset = (workflow.nodes.length % 5) * 28
    const defaults: WorkflowNode['data'] =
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
            : type === 'condition'
              ? {
                  conditionVar: variables[0]?.name || 'business_type',
                  conditionOp: 'not_empty',
                  conditionValue: '',
                }
              : type === 'crm_label'
                ? { labelId: 'hot_lead', saveToCrmStage: '' }
                : type === 'send_link'
                  ? {
                      message: 'Use this link to continue:',
                      linkUrl:
                        'https://www.cillah.dev/go/{{channel}}/consultation?thread={{thread_id}}',
                    }
                  : type === 'api_call'
                    ? { apiMethod: 'POST', apiUrl: '', apiOutputVar: 'api_result' }
                    : type === 'human_handoff'
                      ? { handoffReason: 'Routed to human agent by workflow.' }
                      : {}

    const newNode: WorkflowNode = {
      id,
      type,
      title: WORKFLOW_NODE_META[type].label,
      x: Math.max(40, scrollX + 120 + offset),
      y: Math.max(40, scrollY + 120 + offset),
      data: defaults,
    }
    onChange({
      ...workflow,
      nodes: [...workflow.nodes, newNode],
    })
    setSelectedNodeId(id)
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

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (!dragging) return
    const dx = (e.clientX - dragging.startX) / zoom
    const dy = (e.clientY - dragging.startY) / zoom
    updateNode(dragging.nodeId, (n) => ({
      ...n,
      x: Math.max(20, Math.round(dragging.origX + dx)),
      y: Math.max(20, Math.round(dragging.origY + dy)),
    }))
  }

  const handleCanvasPointerUp = () => {
    if (dragging) setDragging(null)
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

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[190px_1fr_290px] gap-3 w-full min-w-0">
      {/* LEFT PALETTE (Voiceflow-style node picker) */}
      <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-3 space-y-3 max-h-[640px] overflow-y-auto [scrollbar-width:thin]">
        <div className="flex items-center justify-between">
          <p className="text-[10px] font-black uppercase tracking-wider text-[#C9A66B]">
            Add Nodes
          </p>
        </div>
        {PALETTE_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1.5">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-1">
              {group.title}
            </p>
            <div className="grid grid-cols-2 xl:grid-cols-1 gap-1.5">
              {group.items.map((type) => {
                const meta = WORKFLOW_NODE_META[type]
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addNode(type)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#090B12] hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/20 text-left transition-colors cursor-pointer"
                    title={meta.description}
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
          </div>
        ))}
      </div>

      {/* CENTER DOTTED DRAG-AND-DROP CANVAS */}
      <div className="rounded-2xl bg-[#0B0F1A] border border-white/10 flex flex-col overflow-hidden min-h-[540px] max-h-[640px] min-w-0">
        {/* Canvas Toolbar */}
        <div className="px-3 py-2 border-b border-white/[0.08] bg-[#0F1422] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-bold text-white truncate">{workflow.name}</span>
            <span className="text-[10px] text-slate-400">
              {workflow.nodes.length} nodes · {workflow.edges.length} links
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {connecting && (
              <button
                type="button"
                onClick={() => setConnecting(null)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-bold cursor-pointer"
              >
                <X className="w-3 h-3" /> Cancel link (click a target node)
              </button>
            )}
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.1).toFixed(2))))}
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
              onClick={() => setZoom((z) => Math.min(1.2, Number((z + 0.1).toFixed(2))))}
              className="p-1.5 rounded-lg bg-[#090B12] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Scrollable Dotted Canvas */}
        <div
          ref={setCanvasScrollRefEl}
          className="flex-1 overflow-auto relative [scrollbar-width:thin]"
          style={{
            backgroundImage: 'radial-gradient(rgba(148,163,184,0.22) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerUp}
          onClick={() => {
            if (connecting) setConnecting(null)
          }}
        >
          <div
            style={{
              width: `${canvasBounds.width * zoom}px`,
              height: `${canvasBounds.height * zoom}px`,
              position: 'relative',
            }}
          >
            <div
              style={{
                width: `${canvasBounds.width}px`,
                height: `${canvasBounds.height}px`,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
                position: 'absolute',
                top: 0,
                left: 0,
              }}
            >
              {/* Curved SVG Edges */}
              <svg
                width={canvasBounds.width}
                height={canvasBounds.height}
                className="absolute inset-0 pointer-events-none"
              >
                {workflow.edges.map((edge) => {
                  const src = workflow.nodes.find((n) => n.id === edge.source)
                  const dst = workflow.nodes.find((n) => n.id === edge.target)
                  if (!src || !dst) return null
                  const handles = getOutputHandles(src)
                  const hIdx = Math.max(
                    0,
                    handles.findIndex((h) => h.id === edge.sourceHandle)
                  )
                  const x1 = src.x + NODE_WIDTH
                  const y1 = src.y + 66 + (src.data?.message ? 24 : 0) + hIdx * 24 + 10
                  const x2 = dst.x
                  const y2 = dst.y + 24
                  const curve = Math.max(60, Math.abs(x2 - x1) * 0.45)
                  const d = `M ${x1} ${y1} C ${x1 + curve} ${y1}, ${x2 - curve} ${y2}, ${x2} ${y2}`
                  const isVisited = visitedSet.has(src.id) && visitedSet.has(dst.id)
                  const midX = (x1 + x2) / 2
                  const midY = (y1 + y2) / 2
                  return (
                    <g key={edge.id}>
                      <path
                        d={d}
                        fill="none"
                        stroke={isVisited ? '#34d399' : '#64748b'}
                        strokeWidth={isVisited ? 2.5 : 1.75}
                        strokeOpacity={isVisited ? 0.95 : 0.65}
                      />
                      <circle cx={x2} cy={y2} r={3.5} fill={isVisited ? '#34d399' : '#C9A66B'} />
                      {edge.label && (
                        <g>
                          <rect
                            x={midX - 42}
                            y={midY - 9}
                            width={84}
                            height={18}
                            rx={9}
                            fill="#090B12"
                            stroke={isVisited ? '#34d399' : '#334155'}
                            strokeWidth={1}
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
                    </g>
                  )
                })}
              </svg>

              {/* Draggable Nodes */}
              {workflow.nodes.map((node) => {
                const meta = WORKFLOW_NODE_META[node.type]
                const isSelected = selectedNodeId === node.id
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
                    onClick={(e) => {
                      e.stopPropagation()
                      if (connecting && connecting.sourceId !== node.id) {
                        connectEdge(
                          connecting.sourceId,
                          connecting.sourceHandle,
                          node.id,
                          connecting.label
                        )
                        setConnecting(null)
                        return
                      }
                      setSelectedNodeId(node.id)
                    }}
                    className={`rounded-2xl bg-[#111726] border-2 shadow-xl transition-shadow select-none ${
                      isSelected
                        ? 'border-[#C9A66B] shadow-[#C9A66B]/20'
                        : isVisited
                          ? 'border-emerald-400 shadow-emerald-500/20'
                          : connecting && connecting.sourceId !== node.id
                            ? 'border-amber-400/70 cursor-crosshair'
                            : `${meta.accentBorder}`
                    }`}
                  >
                    {/* Input dot */}
                    {node.type !== 'start' && (
                      <div
                        className="w-3 h-3 rounded-full bg-slate-300 border-2 border-[#0B0F1A] absolute -left-[7px] top-[18px]"
                        title="Incoming connection"
                      />
                    )}

                    {/* Node Drag Header */}
                    <div
                      onPointerDown={(e) => {
                        if (connecting) return
                        e.stopPropagation()
                        setSelectedNodeId(node.id)
                        setDragging({
                          nodeId: node.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: node.x,
                          origY: node.y,
                        })
                      }}
                      className={`px-3 py-2 rounded-t-[14px] border-b border-white/[0.07] flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing ${meta.accentBg}`}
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
                      {node.type === 'capture_input' && node.data?.variableName && (
                        <p className="text-[10px] text-sky-300 font-semibold">
                          Saves → {`{{${node.data.variableName}}}`}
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

                      {/* Output Ports */}
                      <div className="space-y-1 pt-0.5">
                        {handles.map((h) => {
                          const linkedEdge = workflow.edges.find(
                            (e) => e.source === node.id && e.sourceHandle === h.id
                          )
                          const isActiveSource =
                            connecting?.sourceId === node.id && connecting?.sourceHandle === h.id
                          return (
                            <div
                              key={h.id}
                              className="flex items-center justify-between gap-2 text-[10px] px-2 py-1 rounded-lg bg-[#090B12] border border-white/[0.06] relative"
                            >
                              <span className="text-slate-300 truncate font-semibold">
                                {h.label}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setConnecting({
                                    sourceId: node.id,
                                    sourceHandle: h.id,
                                    label: h.id === 'next' ? undefined : h.label,
                                  })
                                }}
                                title="Click, then click another node to connect"
                                className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 cursor-pointer transition-transform hover:scale-125 ${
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
          </div>
        </div>
      </div>

      {/* RIGHT INSPECTOR PANEL */}
      <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-3.5 space-y-3 max-h-[640px] overflow-y-auto [scrollbar-width:thin]">
        {!selectedNode ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Click any node on the canvas to edit its message, buttons, variables, or connections.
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

            {/* Message text (for message_buttons, capture_input, send_link) */}
            {(selectedNode.type === 'message_buttons' ||
              selectedNode.type === 'capture_input' ||
              selectedNode.type === 'send_link') && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Message Text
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
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                />
                {variables.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {variables.slice(0, 6).map((v) => (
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
                )}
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
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Optional Quick Button (e.g. Use This Number)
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

            {/* AI Respond config */}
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
                    <option value="signed_up">Signed Up (Teal)</option>
                    <option value="nurture">Nurture (Blue)</option>
                    <option value="resolved">Resolved (Green)</option>
                    <option value="request_human">Request Human (Red)</option>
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

            {/* Send Link config */}
            {selectedNode.type === 'send_link' && (
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Tracked Link URL
                </label>
                <input
                  type="text"
                  value={selectedNode.data?.linkUrl || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, linkUrl: e.target.value },
                    }))
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090B12] border border-white/10 text-[11px] text-[#E5C687]"
                />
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

            {/* Human Handoff config */}
            {selectedNode.type === 'human_handoff' && (
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Escalation Note
                </label>
                <textarea
                  rows={2}
                  value={selectedNode.data?.handoffReason || ''}
                  onChange={(e) =>
                    updateNode(selectedNode.id, (n) => ({
                      ...n,
                      data: { ...n.data, handoffReason: e.target.value },
                    }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white"
                />
              </div>
            )}

            {/* Outgoing Connections (easy dropdown fallback for desktop & mobile!) */}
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
    </div>
  )
}
