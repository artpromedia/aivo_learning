package com.aivo.stagepointer

import android.content.Context
import android.view.MotionEvent
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView
import expo.modules.kotlin.viewevent.EventDispatcher

class StagePointerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StagePointer")
    View(StagePointerView::class) { Events("onPointerSample") }
  }
}
class StagePointerView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onPointerSample by EventDispatcher()
  private val active = mutableSetOf<Int>()
  private fun cancelAll() {
    active.forEach { onPointerSample(mapOf("phase" to "cancel", "pointerId" to it, "pointerType" to "unknown", "samples" to emptyList<Any>())) }
    active.clear()
  }
  override fun onDetachedFromWindow() { cancelAll(); super.onDetachedFromWindow() }
  override fun onWindowFocusChanged(hasWindowFocus: Boolean) { super.onWindowFocusChanged(hasWindowFocus); if (!hasWindowFocus) cancelAll() }
  override fun onTouchEvent(event: MotionEvent): Boolean {
    if (event.actionMasked == MotionEvent.ACTION_CANCEL) { cancelAll(); return true }
    val indices = if (event.actionMasked == MotionEvent.ACTION_MOVE) (0 until event.pointerCount).toList() else listOf(event.actionIndex)
    for (index in indices) {
      val id = event.getPointerId(index)
      val phase = when (event.actionMasked) {
        MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> "down"
        MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> "up"
        else -> "move"
      }
      if (phase == "down") { active.add(id); parent?.requestDisallowInterceptTouchEvent(true) }
      if (!active.contains(id)) continue
      val tool = event.getToolType(index)
      val pointer = when (tool) { MotionEvent.TOOL_TYPE_STYLUS, MotionEvent.TOOL_TYPE_ERASER -> "pen"; MotionEvent.TOOL_TYPE_FINGER -> "touch"; MotionEvent.TOOL_TYPE_MOUSE -> "mouse"; else -> "unknown" }
      val samples = (0 until event.historySize).map { h -> mapOf("x" to event.getHistoricalX(index, h), "y" to event.getHistoricalY(index, h), "tMs" to event.getHistoricalEventTime(h).toDouble(), "pressure" to event.getHistoricalPressure(index, h).coerceIn(0f, 1f)) }.toMutableList()
      samples.add(mapOf("x" to event.getX(index), "y" to event.getY(index), "tMs" to event.eventTime.toDouble(), "pressure" to event.getPressure(index).coerceIn(0f, 1f)))
      onPointerSample(mapOf("phase" to phase, "pointerId" to id, "pointerType" to pointer, "eraser" to (tool == MotionEvent.TOOL_TYPE_ERASER), "samples" to samples))
      if (phase == "up") active.remove(id)
    }
    if (active.isEmpty()) { parent?.requestDisallowInterceptTouchEvent(false); performClick() }
    return true
  }
  override fun performClick(): Boolean { super.performClick(); return true }
}
